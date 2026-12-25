// Acts as another signed-in device by changing the test user's notes directly.
import { randomUUID } from "node:crypto"
import { connect } from "./api.mjs"

const usage = `Usage: node remote.mjs <command>
  list                          show every note with version, path and text
  create <title> <text> [path]  add a note
  edit <title> <text>           replace a note's text and increase its version
  rename <title> <new title>    change only the title and increase the version
  move <title> <path>           change only the folder
  clear                         delete all remote notes of the test user`

const [command, title, text, path = ""] = process.argv.slice(2)
const required = { create: 3, edit: 3, rename: 3, move: 3, list: 1, clear: 1 }
if (!required[command] || process.argv.length - 2 < required[command]) {
  console.error(usage)
  process.exit(1)
}

const { call, encrypt, decrypt } = await connect()
const notes = await call("/notes")

function find() {
  const matches = notes.filter(note => note.title === title)
  if (matches.length !== 1)
    throw new Error(`${matches.length} notes are titled "${title}", expected 1`)
  return matches[0]
}
const update = (note, changes) =>
  call(`/notes/${note.id}`, {
    method: "PUT",
    body: {
      ...changes,
      version: note.version + 1,
      expected_version: note.version,
    },
  })

if (command === "create") {
  const id = randomUUID()
  await call("/note", {
    method: "PUT",
    body: { id, title, date: new Date().toISOString(), ...(await encrypt(text)) },
  })
  await call(`/notes/${id}/file`, { method: "PUT", body: { title, path } })
} else if (command === "edit") {
  await update(find(), await encrypt(text))
} else if (command === "rename") {
  await update(find(), { title: text })
} else if (command === "move") {
  const note = find()
  await call(`/notes/${note.id}/file`, {
    method: "PUT",
    body: { title: note.file?.title ?? note.title, path: text },
  })
} else if (command === "clear" && notes.length) {
  await call("/notes", { method: "DELETE", body: { ids: notes.map(n => n.id) } })
}

const current = await call("/notes")
console.log(
  JSON.stringify(
    await Promise.all(
      current.map(async note => ({
        id: note.id,
        title: note.title,
        version: note.version,
        file: note.file && [note.file.path, note.file.title].filter(Boolean).join("/"),
        text: await decrypt(note),
      }))
    ),
    null,
    2
  )
)
