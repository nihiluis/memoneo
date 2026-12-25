import type { PlannerItemRow, PlannerItemRowInput } from "@memoneo/shared"
import { beforeEach, describe, expect, it, vi } from "vitest"

// Two devices are two storages; `on` switches which one the app code sees.
const devices = { phone: new Map<string, string>(), laptop: new Map<string, string>() }
let storage = devices.phone
const on = (device: keyof typeof devices) => { storage = devices[device] }

vi.doMock("@react-native-async-storage/async-storage", () => ({
  default: {
    getAllKeys: async () => [...storage.keys()],
    multiGet: async (keys: string[]) => keys.map(key => [key, storage.get(key) ?? null]),
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => { storage.set(key, value) },
    removeItem: async (key: string) => { storage.delete(key) },
  },
}))
vi.doMock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }))
vi.doMock("@/lib/settings/urls", () => ({ getApiUrl: () => "" }))
vi.doMock("@/modules/enckey", () => ({
  default: {
    encryptText: async (text: string) => "i".repeat(16) + btoa(text),
    decryptText: async (text: string) => atob(text),
  },
}))

const servers = {
  todo: new Map<string, PlannerItemRow>(), goal: new Map<string, PlannerItemRow>(), folder: new Map<string, PlannerItemRow>(),
}
type ServerType = keyof typeof servers
const server = servers.todo
let uploads = 0
let duringUpload: (() => Promise<unknown>) | undefined
let loseReply = false
const listRows = async (type: ServerType) => ({ data: [...servers[type].values()] })
async function saveRow(type: ServerType, id: string, input: PlannerItemRowInput) {
  uploads++
  const hook = duringUpload
  duringUpload = undefined
  await hook?.()
  const current = servers[type].get(id)
  if ((current?.version ?? 0) !== input.base_version) {
    return { data: current ? { status: "conflict", item: current } : { status: "missing" } }
  }
  const item = {
    id, version: input.base_version + 1, deleted: !!input.deleted,
    payload: input.payload ?? "", payload_iv: input.payload_iv ?? "",
  }
  servers[type].set(id, item)
  if (loseReply) {
    loseReply = false
    return { error: new Error("Connection lost") }
  }
  return { data: { status: "saved", item } }
}
vi.doMock("@memoneo/shared", () => ({
  createApiClient: () => ({
    getTodos: () => listRows("todo"),
    getGoals: () => listRows("goal"),
    getGoalFolders: () => listRows("folder"),
    saveTodo: (id: string, input: PlannerItemRowInput) => saveRow("todo", id, input),
    saveGoal: (id: string, input: PlannerItemRowInput) => saveRow("goal", id, input),
    saveGoalFolder: (id: string, input: PlannerItemRowInput) => saveRow("folder", id, input),
  }),
}))

const { listPlannerItems, listPlannerRecords, savePlannerChange } = await import("./storage")
const { syncPlanner } = await import("./sync")

const sync = (userId = "user-1", isActive = () => true) => syncPlanner({ token: "token", userId, isActive })
const add = (title: string) => savePlannerChange({ action: "add", draft: { type: "todo", title } })
async function only() {
  const items = await listPlannerItems()
  expect(items).toHaveLength(1)
  if (items[0].type !== "todo") throw new Error("Expected a to-do")
  return items[0]
}
async function edit(draft: { title?: string; description?: string; dueDate?: string }) {
  const original = await only()
  const { type, title, description, dueDate } = original
  await savePlannerChange({ action: "edit", original, draft: { type, title, description, dueDate, ...draft } })
}
async function act(action: "complete" | "delete") {
  await savePlannerChange({ action, item: await only() })
}
/** Puts the same synced item on both devices. */
async function share(title = "Paint") {
  on("phone"); await add(title); await sync()
  on("laptop"); await sync()
}

describe("planner sync", () => {
  beforeEach(() => {
    devices.phone.clear()
    devices.laptop.clear()
    servers.todo.clear()
    servers.goal.clear()
    servers.folder.clear()
    uploads = 0
    duringUpload = undefined
    loseReply = false
    on("phone")
  })

  it("syncs to-dos and goals apart, once and encrypted", async () => {
    await add("Paint")
    await savePlannerChange({ action: "add", draft: { type: "goal", title: "Publish" } })
    await sync()
    await sync()
    expect(uploads).toBe(2)
    for (const [type, title] of [["todo", "Paint"], ["goal", "Publish"]] as const) {
      expect(servers[type].size).toBe(1)
      const [{ payload }] = servers[type].values()
      expect(payload).not.toContain(title)
      expect(JSON.parse(atob(payload)).title).toBe(title)
    }
    const items = await listPlannerItems()
    on("laptop")
    await sync()
    expect(await listPlannerItems()).toEqual(items)
    expect(uploads).toBe(2)
  })

  it("syncs folders with their goals, and keeps the goals when a folder is deleted", async () => {
    const find = async (title: string) => (await listPlannerItems()).find(item => item.title === title)!
    await savePlannerChange({ action: "add", draft: { type: "folder", title: "Work" } })
    const work = await find("Work")
    await savePlannerChange({ action: "add", draft: { type: "folder", title: "2027", parentId: work.id } })
    const year = await find("2027")
    await savePlannerChange({ action: "add", draft: { type: "goal", title: "Publish", folderId: year.id } })
    await savePlannerChange({ action: "hide", item: work })
    await sync()

    on("laptop"); await sync()
    expect(await find("Work")).toMatchObject({ type: "folder", hidden: true })
    expect(await find("Publish")).toMatchObject({ folderId: year.id })
    await savePlannerChange({ action: "move", placements: [{ id: (await find("Publish")).id, folderId: year.id, order: 5 }] })
    await savePlannerChange({ action: "delete", item: year })
    await savePlannerChange({ action: "unhide", item: work })
    await sync()

    on("phone"); await sync()
    expect(await find("2027")).toBeUndefined()
    expect((await find("Work"))).not.toHaveProperty("hidden")
    expect(await find("Publish")).toMatchObject({ folderId: work.id, order: 5 })
  })

  it("keeps fields it does not know when editing", async () => {
    await share()
    const [row] = server.values()
    server.set(row.id, { ...row, version: 2, payload: btoa(JSON.stringify({ ...JSON.parse(atob(row.payload)), priority: 1 })) })
    await sync()
    await edit({ title: "Paint twice" })
    await sync()
    expect(JSON.parse(atob([...server.values()][0].payload))).toMatchObject({ title: "Paint twice", priority: 1 })
  })

  it("combines offline edits to different fields", async () => {
    await share()
    on("phone"); await edit({ title: "Paint hallway" })
    on("laptop"); await act("complete"); await sync()
    on("phone"); await sync()
    on("laptop"); await sync()
    for (const device of ["phone", "laptop"] as const) {
      on(device)
      const item = await only()
      expect(item.title).toBe("Paint hallway")
      expect(item.completedAt).not.toBeNull()
      expect(item.conflict).toBeUndefined()
    }
  })

  it("syncs setting and clearing a due date", async () => {
    await share()
    on("phone"); await edit({ dueDate: "2026-12-31" }); await sync()
    on("laptop"); await sync()
    expect((await only()).dueDate).toBe("2026-12-31")
    await edit({ dueDate: undefined }); await sync()
    on("phone"); await sync()
    expect((await only()).dueDate).toBeUndefined()
  })

  it("offers both values when the same field was edited, and syncs the choice", async () => {
    await share()
    on("phone"); await edit({ title: "Phone" })
    on("laptop"); await edit({ title: "Laptop" }); await sync()
    on("phone"); await sync()
    const item = await only()
    expect(item).toMatchObject({ title: "Laptop", conflict: { title: "Phone" } })
    await savePlannerChange({ action: "resolve", item, use: "other" })
    await sync()
    on("laptop"); await sync()
    expect(await only()).toMatchObject({ title: "Phone" })
  })

  it("syncs deletions, but keeps items edited elsewhere", async () => {
    await share()
    await act("delete"); await sync()
    expect([...server.values()]).toMatchObject([{ deleted: true, payload: "" }])
    on("phone"); await sync()
    expect(await listPlannerRecords(["todo", "goal"])).toEqual([])
    on("laptop"); expect(await listPlannerRecords(["todo", "goal"])).toEqual([])

    server.clear()
    await share()
    on("phone"); await act("delete"); await sync()
    on("laptop"); await edit({ title: "Still needed" }); await sync()
    on("phone"); await sync()
    expect((await only()).title).toBe("Still needed")
  })

  it("keeps edits made during an upload", async () => {
    await add("Paint")
    duringUpload = () => edit({ title: "Paint twice" })
    await sync()
    expect(uploads).toBe(2)
    on("laptop"); await sync()
    expect((await only()).title).toBe("Paint twice")
  })

  it("merges when another device saves between download and upload", async () => {
    await share()
    on("phone"); await edit({ title: "Phone" })
    duringUpload = async () => {
      on("laptop")
      const item = await only()
      // Written straight to the server, since one device's sync is waiting here.
      server.set(item.id, {
        ...server.get(item.id)!, version: 2,
        payload: btoa(JSON.stringify({ ...item, description: "Laptop" })),
      })
      on("phone")
    }
    await sync()
    expect(await only()).toMatchObject({ title: "Phone", description: "Laptop" })
    expect([...server.values()][0].version).toBe(3)
  })

  it("recognizes its own upload after a lost reply, even if edited or deleted since", async () => {
    await add("One")
    loseReply = true
    await expect(sync()).rejects.toThrow("Connection lost")
    await edit({ title: "Two" })
    loseReply = true
    await expect(sync()).rejects.toThrow("Connection lost")
    await edit({ title: "Three" })
    await sync()
    const item = await only()
    expect(item.title).toBe("Three")
    expect(item.conflict).toBeUndefined()

    await add("Mistake")
    loseReply = true
    await expect(sync()).rejects.toThrow("Connection lost")
    const mistake = (await listPlannerItems()).find(({ title }) => title === "Mistake")!
    await savePlannerChange({ action: "delete", item: mistake })
    await sync()
    expect((await only()).title).toBe("Three")
    expect(server.get(mistake.id)?.deleted).toBe(true)
  })

  it("does not overwrite changes that arrive while an item is being edited", async () => {
    await share()
    on("phone")
    const original = await only()
    on("laptop"); await edit({ description: "Two coats" }); await sync()
    on("phone"); await sync()
    await savePlannerChange({ action: "edit", original, draft: { type: "todo", title: "Paint hallway" } })
    expect(await only()).toMatchObject({ title: "Paint hallway", description: "Two coats" })
  })

  it("uploads again when the server lost its data", async () => {
    await share()
    server.clear()
    await sync()
    expect([...server.values()]).toMatchObject([{ version: 1, deleted: false }])
    expect((await only()).title).toBe("Paint")
  })

  it("keeps accounts apart", async () => {
    await add("Mine")
    await sync("user-1")
    await add("Mine too")
    server.clear()
    await sync("user-2")
    expect(server.size).toBe(0)
    expect(await listPlannerItems()).toEqual([])
    await sync("user-1")
    expect((await listPlannerItems()).map(({ title }) => title).sort()).toEqual(["Mine", "Mine too"])
  })

  it("stops uploading once signed out", async () => {
    await add("Mine")
    let active = true
    const checks = vi.fn(() => active)
    checks.mockImplementationOnce(() => { active = false; return true })
    await expect(sync("user-1", checks)).rejects.toThrow("Signed out")
    expect(uploads).toBe(0)
  })
})
