// Runs Postgres, the backend and the web app for manual tests, isolated from
// backend/.env, the normal dev ports and any real data.
import { execFileSync, spawn } from "node:child_process"
import { generateKeyPairSync } from "node:crypto"
import fs from "node:fs"
import net from "node:net"
import path from "node:path"
import { ensureUser } from "./api.mjs"
import { databaseUrl, ports, repoRoot, stateDir, urls, user } from "./config.mjs"

const POSTGRES_PACKAGE = "embedded-postgres@18.7.0-beta.19"
const postgresDir = path.join(stateDir, "postgres")
const dataDir = path.join(stateDir, "data")
const runDir = path.join(stateDir, "run")
const keyFile = path.join(stateDir, "jwt-key")
const log = name => path.join(stateDir, `${name}.log`)
const pidFile = name => path.join(runDir, `${name}.pid`)

function postgresBin(name) {
  const os = process.platform === "win32" ? "windows" : process.platform
  return path.join(
    postgresDir,
    `node_modules/@embedded-postgres/${os}-${process.arch}/native/bin/${name}`
  )
}

const portInUse = port =>
  new Promise(resolve => {
    const socket = net.connect(port, "localhost")
    socket.once("connect", () => resolve(true)).once("error", () => resolve(false))
    socket.once("connect", () => socket.destroy())
  })

function runningPid(name) {
  try {
    const [pid, started] = fs.readFileSync(pidFile(name), "utf8").split("\n")
    // The start time guards against signalling an unrelated reused PID.
    return processStart(pid) === started ? Number(pid) : undefined
  } catch {
    return undefined
  }
}
const processStart = pid =>
  execFileSync("ps", ["-o", "lstart=", "-p", String(pid)], {
    encoding: "utf8",
    env: { ...process.env, LC_ALL: "C" },
  }).trim()

async function startProcess(name, port, command, args, options) {
  if (runningPid(name)) return
  if (await portInUse(port))
    throw new Error(
      `Port ${port} (${name}) is used by another program. Set MANUAL_TEST_PORT to another base port.`
    )
  const output = fs.openSync(log(name), "w")
  const child = spawn(command, args, {
    ...options,
    detached: true,
    stdio: ["ignore", output, output],
  })
  await new Promise((resolve, reject) =>
    child.once("spawn", resolve).once("error", reject)
  )
  fs.writeFileSync(pidFile(name), `${child.pid}\n${processStart(child.pid)}`)
  child.unref()
}

async function waitFor(name, url, seconds) {
  for (let i = 0; i < seconds * 2; i++) {
    if (await fetch(url).then(r => r.ok, () => false)) return
    if (!runningPid(name)) break
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  throw new Error(`${name} did not become ready. See ${log(name)}`)
}

async function startPostgres() {
  if (!fs.existsSync(postgresBin("postgres"))) {
    console.log("Downloading Postgres binaries (first run only)…")
    fs.mkdirSync(postgresDir, { recursive: true })
    execFileSync(
      "npm",
      ["install", "--prefix", postgresDir, "--no-audit", "--no-fund", POSTGRES_PACKAGE],
      { stdio: "inherit" }
    )
  }
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
    const passwordFile = path.join(runDir, "pgpass")
    fs.writeFileSync(passwordFile, "postgres")
    execFileSync(postgresBin("initdb"), [
      "-D", dataDir, "-U", "postgres", "-A", "scram-sha-256", `--pwfile=${passwordFile}`,
      "-E", "UTF8", "--locale=C",
    ], { stdio: "ignore" })
    fs.rmSync(passwordFile)
  }
  if (!postgresRunning()) {
    if (await portInUse(ports.postgres))
      throw new Error(`Port ${ports.postgres} (postgres) is used by another program. Set MANUAL_TEST_PORT.`)
    execFileSync(postgresBin("pg_ctl"), [
      "-D", dataDir, "-l", log("postgres"), "-w",
      "-o", `-p ${ports.postgres} -c listen_addresses=127.0.0.1 -c unix_socket_directories=`,
      "start",
    ], { stdio: "ignore" })
  }

  const { default: pg } = await import(
    path.join(postgresDir, "node_modules/pg/lib/index.js")
  )
  const client = new pg.Client(databaseUrl("postgres"))
  await client.connect()
  for (const name of ["memoneo", "memoneo_test"]) {
    const found = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name])
    if (!found.rowCount) await client.query(`CREATE DATABASE ${name}`)
  }
  await client.end()
}

function postgresRunning() {
  try {
    execFileSync(postgresBin("pg_ctl"), ["-D", dataDir, "status"], { stdio: "ignore" })
    return true
  } catch {
    return false
  }
}

function signingKey() {
  if (!fs.existsSync(keyFile)) {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 })
    const pem = privateKey.export({ type: "pkcs1", format: "pem" })
    fs.writeFileSync(keyFile, Buffer.from(pem).toString("base64"), { mode: 0o600 })
  }
  return fs.readFileSync(keyFile, "utf8")
}

async function startBackend() {
  if (runningPid("backend")) return
  const binary = path.join(stateDir, "memoneo")
  execFileSync("go", ["build", "-o", binary, "./cmd/memoneo"], {
    cwd: path.join(repoRoot, "backend"),
    stdio: "inherit",
  })
  await startProcess("backend", ports.backend, binary, [], {
    // Not backend/, so its .env and the database it names are never loaded.
    cwd: runDir,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      PORT: String(ports.backend),
      DATABASE_URL: databaseUrl("memoneo"),
      ALLOW_ORIGINS: urls.web,
      AUTH_JWT_SIGNING_KEY: signingKey(),
      AUTH_SIGNUP_ENABLED: "true",
    },
  })
  await waitFor("backend", urls.health, 30)
}

async function startWeb() {
  await startProcess(
    "web",
    ports.web,
    "pnpm",
    ["app", "web", "--port", String(ports.web)],
    {
      cwd: path.join(repoRoot, "frontend"),
      env: {
        ...process.env,
        BROWSER: "none",
        EXPO_NO_TELEMETRY: "1",
        EXPO_PUBLIC_AUTH_BASE_URL: urls.auth,
        EXPO_PUBLIC_API_BASE_URL: urls.api,
        EXPO_PUBLIC_TRANSCRIBE_BASE_URL: "http://localhost:9",
      },
    }
  )
  await waitFor("web", urls.web, 120)
}

async function stopProcess(name) {
  const pid = runningPid(name)
  if (pid) {
    // Started detached, so the negative PID covers its children too.
    process.kill(-pid, "SIGTERM")
    for (let i = 0; i < 40 && runningPid(name); i++)
      await new Promise(resolve => setTimeout(resolve, 250))
    if (runningPid(name)) process.kill(-pid, "SIGKILL")
  }
  fs.rmSync(pidFile(name), { force: true })
}

async function stop() {
  await stopProcess("web")
  await stopProcess("backend")
  if (postgresRunning())
    execFileSync(postgresBin("pg_ctl"), ["-D", dataDir, "-m", "fast", "-w", "stop"], { stdio: "ignore" })
}

function status() {
  console.log(`backend   ${runningPid("backend") ? "running" : "stopped"}  ${urls.health}
web       ${runningPid("web") ? "running" : "stopped"}  ${urls.web}
postgres  ${postgresRunning() ? "running" : "stopped"}  ${databaseUrl("memoneo")}
login     ${user.mail} / ${user.password}
go tests  TEST_DATABASE_URL='${databaseUrl("memoneo_test")}'
logs      ${stateDir}/*.log`)
}

const command = process.argv[2]
fs.mkdirSync(runDir, { recursive: true })
if (command === "start") {
  await startPostgres()
  await startBackend()
  await ensureUser()
  if (!process.argv.includes("--no-web")) await startWeb()
  status()
} else if (command === "restart-backend") {
  await stopProcess("backend")
  await startBackend()
  status()
} else if (command === "stop") {
  await stop()
  status()
} else if (command === "reset") {
  await stop()
  fs.rmSync(dataDir, { recursive: true, force: true })
  console.log("Stopped the stack and deleted its database.")
} else if (command === "status") {
  status()
} else {
  console.error("Usage: node stack.mjs start [--no-web] | restart-backend | status | stop | reset")
  process.exit(1)
}
