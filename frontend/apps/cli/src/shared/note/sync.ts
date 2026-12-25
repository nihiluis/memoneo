import { Command } from "@oclif/core"
import {
  decideSync,
  getLocalTitle,
  hasSameLocation,
  LocalNoteChangedError,
  MemoneoApiClient,
  type NoteSyncDevice,
  type SyncDecision,
  syncExistingNote,
} from "@memoneo/shared"
import { SingleBar } from "cli-progress"
import { cliUx } from "../../lib/reexports.js"
import { MarkdownFileInfo } from "../../lib/files.js"
import { promptConfirmation } from "../confirmation.js"
import { MemoneoFileCache } from "../fileCache.js"
import { Note } from "./index.js"
import { limitTitleLength } from "./noteTitle.js"

interface SyncNotesConfig {
  notes: Note[]
  mdFiles: MarkdownFileInfo[]
  cache: MemoneoFileCache
  command: Pick<Command, "log" | "warn">
  apiClient: MemoneoApiClient
  device: NoteSyncDevice
  confirm?: (question: string) => Promise<boolean>
}

interface PlannedSync {
  mdFile: MarkdownFileInfo
  note: Note
  decision: SyncDecision
  moved: boolean
}

/** Syncs notes that exist both locally and on remote. */
export async function syncNotes({
  notes,
  mdFiles,
  cache,
  command,
  apiClient,
  device,
  confirm = question => promptConfirmation(command as Command, question),
}: SyncNotesConfig) {
  const notesById = new Map(notes.map(note => [note.id, note]))
  const plans: PlannedSync[] = []

  cliUx.action.start("Retrieving local and remote changes to notes")
  for (const mdFile of mdFiles) {
    const id = mdFile.metadata.id
    if (!id) {
      continue
    }

    const note = notesById.get(id)
    if (!note) {
      command.warn(
        `Found local note ${id} which does not exist on remote. Skipping sync. Manual fix is necessary.`
      )
      continue
    }

    plans.push({
      mdFile,
      note,
      decision: await decideSync(device, mdFile, note, cache.notes[id]),
      moved: !hasSameLocation(mdFile, note),
    })
  }
  cliUx.action.stop()

  const outgoing = plans.filter(
    ({ decision, moved }) =>
      decision === "upload" || (decision === "none" && moved)
  )
  const incoming = plans.filter(
    ({ decision }) => decision !== "upload" && decision !== "none"
  )

  const run = (selected: PlannedSync[], label: string) =>
    runPlans(selected, label, { cache, command, apiClient, device })

  if (outgoing.length === 0) {
    command.log("No note changes found that could be written to remote.")
  } else {
    command.log("\nLocal changes to write to remote:")
    outgoing.forEach(plan => command.log(describePlan(plan)))
    command.log("")
    if (await confirm("Do you want to write these changes to remote?")) {
      await run(outgoing, "Update remote notes")
    }
  }

  if (incoming.length === 0) {
    command.log("No remote note changes found to apply to local.")
  } else {
    command.log("\nRemote changes to write to local:")
    incoming.forEach(plan => command.log(describePlan(plan)))
    command.log("")
    if (await confirm("Do you want to write these changes to local?")) {
      await run(incoming, "Update local notes")
    }
  }
}

function describePlan({ mdFile, note, decision }: PlannedSync) {
  const title = `* ${limitTitleLength(getLocalTitle(mdFile))}`
  switch (decision) {
    case "none":
      return `${title} - moved from ${formatLocation(note.file)} to ${formatLocation({ path: mdFile.path, title: mdFile.fileName })}`
    case "conflict":
      return `${title} - edited here and on another device. Your version will be saved as a conflict copy.`
    case "adopt":
      return `${title} - same content, only the version is updated`
    default:
      return title
  }
}

function formatLocation(file: Note["file"]) {
  return file ? [file.path, file.title].filter(Boolean).join("/") : "nowhere"
}

async function runPlans(
  plans: PlannedSync[],
  label: string,
  {
    cache,
    command,
    apiClient,
    device,
  }: Pick<SyncNotesConfig, "cache" | "command" | "apiClient" | "device">
) {
  const messages: string[] = []
  const progress = new SingleBar({
    format: `${label}... | {bar} | {value}/{total} notes`,
    barCompleteChar: "\u2588",
    barIncompleteChar: "\u2591",
  })

  progress.start(plans.length, 0)
  try {
    for (const { mdFile, note, moved } of plans) {
      try {
        // Decides again, because the note may have changed on remote since.
        const decision = await syncExistingNote(
          apiClient,
          device,
          mdFile,
          note,
          cache.notes[note.id]
        )
        if (decision === "conflict") {
          messages.push(
            `"${getLocalTitle(mdFile)}" was edited on two devices. Your version was saved next to it as a conflict copy.`
          )
        }
      } catch (error) {
        if (!(error instanceof LocalNoteChangedError)) throw error
        messages.push(error.message)
        continue
      }

      if (moved) {
        const { error } = await apiClient.upsertNoteFiles([
          { title: mdFile.fileName, path: mdFile.path, note_id: note.id },
        ])
        if (error) {
          throw error
        }
      }
      progress.increment()
    }
  } finally {
    progress.stop()
    // Warnings inside the loop would be drawn over by the progress bar.
    messages.forEach(message => command.warn(message))
  }
}
