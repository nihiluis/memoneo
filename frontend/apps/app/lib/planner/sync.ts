import { createApiClient, type PlannerItemRow, type PlannerItemRowInput } from "@memoneo/shared"

import { getApiUrl } from "@/lib/settings/urls"
import enckey from "@/modules/enckey"

import type { PlannerItem, PlannerItemRef, PlannerItemType } from "./items"
import { withPlannerLock } from "./lock"
import { isSamePlannerItem, mergePlannerItem, type PlannerItemState } from "./merge"
import {
  claimPlannerItems,
  getRecordState,
  listPlannerRecords,
  needsUpload,
  updatePlannerRecord,
  type PlannerRecord,
} from "./storage"

const IV_LENGTH = 16
const MAX_UPLOAD_ATTEMPTS = 5

type SyncSession = {
  token: string
  userId: string
  /** False once the user has signed out or switched accounts. */
  isActive: () => boolean
}

type Client = ReturnType<typeof createApiClient>

/** Each type has its own table, which syncs in the same way. */
const tables = {
  todo: {
    list: (client: Client) => client.getTodos(),
    save: (client: Client, id: string, input: PlannerItemRowInput) => client.saveTodo(id, input),
  },
  goal: {
    list: (client: Client) => client.getGoals(),
    save: (client: Client, id: string, input: PlannerItemRowInput) => client.saveGoal(id, input),
  },
  folder: {
    list: (client: Client) => client.getGoalFolders(),
    save: (client: Client, id: string, input: PlannerItemRowInput) => client.saveGoalFolder(id, input),
  },
}

export function syncPlanner(session: SyncSession): Promise<void> {
  return withPlannerLock("sync", async () => {
    assertActive(session)
    await claimPlannerItems(session.userId)

    const client = createApiClient(session.token, getApiUrl(""))
    await syncTable(client, session, "todo")
    await syncTable(client, session, "folder")
    await syncTable(client, session, "goal")
  })
}

async function syncTable(client: Client, session: SyncSession, type: PlannerItemType) {
  const { data: rows, error } = await tables[type].list(client)
  if (error) throw error
  if (!rows) throw new Error("Unable to load planner items.")

  await pull(session, type, rows)
  for (const record of await listOwnRecords(session, type)) {
    if (needsUpload(record)) await push(client, session, record.item)
  }
}

async function pull(session: SyncSession, type: PlannerItemType, rows: PlannerItemRow[]) {
  const records = new Map((await listOwnRecords(session, type)).map(record => [record.item.id, record]))
  for (const row of rows) {
    if (records.get(row.id)?.baseVersion !== row.version) await applyRow(session, type, row)
    records.delete(row.id)
  }
  // Deletions leave a marker, so a synced item the server doesn't know was lost there.
  for (const record of records.values()) {
    if (record.baseVersion > 0) await forgetServerVersion(record.item)
  }
}

async function push(client: Client, session: SyncSession, ref: PlannerItemRef) {
  for (let attempt = 0; attempt < MAX_UPLOAD_ATTEMPTS; attempt++) {
    const record = await updatePlannerRecord(ref, current => {
      if (!current || (current.deleted && current.baseVersion === 0)) return undefined
      return needsUpload(current) ? { ...current, sent: getRecordState(current) } : current
    })
    if (!record || !needsUpload(record)) return

    const sent = getRecordState(record)
    const content = sent ? await encryptItem(sent) : { payload: "", payload_iv: "" }
    // The encryption key is global: never upload with the key of the next account.
    assertActive(session)
    const { data: result, error } = await tables[ref.type].save(client, ref.id, {
      ...content,
      base_version: record.baseVersion,
      deleted: !sent,
    })
    if (error) throw error
    if (!result) throw new Error("Unable to save planner item.")

    if (result.status === "saved") {
      const { version } = result.item
      // The item may have been changed again during the upload; the loop then sends that.
      await updatePlannerRecord(ref, current => current && settle({ ...current, base: sent, baseVersion: version }))
    } else if (result.status === "conflict") {
      await applyRow(session, ref.type, result.item)
    } else {
      await forgetServerVersion(ref)
    }
  }
  throw new Error("A planner item keeps changing on another device.")
}

/** Merges a server version into the local record. */
async function applyRow(session: SyncSession, type: PlannerItemType, row: PlannerItemRow) {
  const remote = row.deleted ? null : await decryptItem(type, row)
  assertActive(session)
  await updatePlannerRecord({ type, id: row.id }, record => {
    if (!record) {
      return remote
        ? { item: remote, base: remote, baseVersion: row.version, ownerId: session.userId }
        : undefined
    }

    // Finding our own upload means that only its reply was lost.
    const uploaded = record.sent !== undefined && isSamePlannerItem(record.sent, remote)
    const { item, conflict } = mergePlannerItem({
      base: uploaded ? remote : record.base,
      local: getRecordState(record),
      remote,
      conflict: record.conflict,
    })
    return settle({
      ...record,
      item: item ?? record.item,
      deleted: !item,
      base: remote,
      baseVersion: row.version,
      conflict,
    })
  })
}

/** Clears the pending upload, and drops records that are deleted on both sides. */
function settle(record: PlannerRecord): PlannerRecord | undefined {
  if (record.deleted && !record.base) return undefined
  return { ...record, sent: undefined }
}

async function forgetServerVersion(ref: PlannerItemRef) {
  await updatePlannerRecord(ref, record =>
    record && settle({ ...record, base: null, baseVersion: 0 })
  )
}

async function listOwnRecords({ userId }: SyncSession, type: PlannerItemType) {
  return (await listPlannerRecords([type])).filter(record => record.ownerId === userId)
}

function assertActive(session: SyncSession) {
  if (!session.isActive()) throw new Error("Signed out during planner sync.")
}

/** Encrypts every field, including any that a newer version of the app has added. */
async function encryptItem({ id: _id, type: _type, ...content }: PlannerItem) {
  const encrypted = await enckey.encryptText(JSON.stringify(content))
  return { payload: encrypted.substring(IV_LENGTH), payload_iv: encrypted.substring(0, IV_LENGTH) }
}

async function decryptItem(type: PlannerItemType, row: PlannerItemRow): Promise<PlannerItemState> {
  const content = JSON.parse(await enckey.decryptText(row.payload, row.payload_iv))
  return { ...content, type, id: row.id }
}
