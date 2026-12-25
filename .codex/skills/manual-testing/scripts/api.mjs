import { webcrypto as crypto } from "node:crypto"
import { urls, user } from "./config.mjs"

const encoder = new TextEncoder()
const base64 = bytes => Buffer.from(bytes).toString("base64")
const bytes = text => Buffer.from(text, "base64")

export async function request(url, { token, method = "GET", body } = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  })
  const text = await response.text()
  if (!response.ok) {
    throw Object.assign(
      new Error(`${method} ${url}: ${response.status} ${text}`),
      { status: response.status }
    )
  }
  return text ? JSON.parse(text) : undefined
}

async function passwordKey(salt, iterations) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(user.password),
    "PBKDF2",
    false,
    ["deriveKey"]
  )
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  )
}

const login = () => request(`${urls.auth}/login`, { method: "POST", body: user })

/** Registers the test user with an encryption key, unless it already exists. */
export async function ensureUser() {
  let session = await login().catch(error => {
    if (error.status === 401) return undefined
    throw error
  })
  session ??= await request(`${urls.auth}/register`, {
    method: "POST",
    body: user,
  })
  if (session.enckey) return

  // Same v2 envelope as frontend/apps/cli/src/lib/key.ts.
  const noteKey = crypto.getRandomValues(new Uint8Array(32))
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const iterations = 310_000
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await passwordKey(salt, iterations),
    noteKey
  )
  const envelope = JSON.stringify({
    version: "v2",
    kdf: "PBKDF2-SHA256",
    iterations,
    salt: base64(salt),
    ciphertext: base64(new Uint8Array(ciphertext)),
  })
  await request(`${urls.auth}/enckey/save`, {
    token: session.token,
    method: "POST",
    body: { key: `v2:${base64(encoder.encode(envelope))}`, salt: base64(iv) },
  })
}

/** Signs in like a separate device and returns encrypted note access. */
export async function connect() {
  const { token, enckey } = await login()
  const envelope = JSON.parse(bytes(enckey.key.slice(3)).toString())
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes(enckey.salt) },
    await passwordKey(bytes(envelope.salt), envelope.iterations),
    bytes(envelope.ciphertext)
  )
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ])

  return {
    call: (path, options) => request(`${urls.api}${path}`, { token, ...options }),
    async encrypt(text) {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const encrypted = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        encoder.encode(text)
      )
      return { body: base64(new Uint8Array(encrypted)), body_iv: base64(iv) }
    },
    async decrypt(note) {
      const text = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: bytes(note.body_iv) },
        key,
        bytes(note.body)
      )
      return new TextDecoder().decode(text)
    },
  }
}
