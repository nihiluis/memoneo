import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"

import { testingLibrary } from "../../test/react-native-testing"

const values = new Map<string, string>([["notes-cache", "{}"]])
const storage = {
  getAllKeys: async () => [...values.keys()],
  multiGet: async (keys: string[]) => keys.map(key => [key, values.get(key) ?? null]),
  getItem: async (key: string) => values.get(key) ?? null,
  setItem: async (key: string, value: string) => { values.set(key, value) },
  removeItem: async (key: string) => { values.delete(key) },
}

vi.doMock("lucide-react-native", () => Object.fromEntries([
  "CalendarDays", "Check", "ChevronDown", "ChevronLeft", "ChevronRight", "CircleCheck", "Ellipsis", "Eye", "EyeOff",
  "FileText", "Folder", "FolderPlus", "GripVertical", "ListChecks", "Menu", "Pencil", "Plus", "Target", "Trash2",
].map(name => [name, () => null])))
let view: string | undefined
const listeners = new Set<() => void>()
vi.doMock("expo-router", async () => {
  const { useSyncExternalStore } = await import("react")
  return {
    useLocalSearchParams: () => ({
      view: useSyncExternalStore(
        listener => { listeners.add(listener); return () => listeners.delete(listener) },
        () => view
      ),
    }),
    useRouter: () => ({
      setParams: (params: { view: string }) => {
        view = params.view
        listeners.forEach(listener => listener())
      },
    }),
  }
})
let permanent = false
vi.doMock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }))
vi.doMock("@react-native-async-storage/async-storage", () => ({ default: storage }))
vi.doMock("@/components/navigation/AppDrawer", () => ({ useAppDrawer: () => ({ openDrawer: vi.fn(), permanent }) }))
vi.doMock("@/components/ui/SafeAreaView", async () => ({
  SafeAreaView: (await import("react-native")).View,
}))

vi.doMock("@/hooks/useColorScheme", () => ({ useColorScheme: () => ({ isDarkColorScheme: true }) }))
vi.doMock("@/components/sync/SyncStatus", () => ({ SyncStatus: () => null }))
vi.doMock("@/lib/alert", () => ({ Alert: { alert: (_title: string, _message: string, buttons: { onPress?: () => void }[]) => buttons[1].onPress?.() } }))

const { PlannerScreen } = await import("./PlannerScreen")
const { fireEvent, render, waitFor } = testingLibrary

function renderPlanner() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><PlannerScreen /></QueryClientProvider>)
}

describe("PlannerScreen", () => {
  it("adds items, edits them, and counts and reopens completions after reload", async () => {
    const screen = await renderPlanner()

    await fireEvent.press(await screen.findByLabelText("Add todo"))
    await fireEvent.changeText(screen.getByLabelText("Title"), "Draft the About page")
    await fireEvent(screen.getByLabelText("Title"), "submitEditing")
    await fireEvent.press(await screen.findByLabelText("Complete Draft the About page"))

    await fireEvent.press(screen.getByText("Goals"))
    await fireEvent.press(screen.getByLabelText("Add goal"))
    await fireEvent.changeText(screen.getByLabelText("Title"), "Publish the portfolio")
    await fireEvent.press(screen.getByText("Add goal"))
    await fireEvent.press(await screen.findByLabelText("Edit Publish the portfolio"))
    await fireEvent.changeText(screen.getByLabelText("Description"), "Put the site online")
    await fireEvent.press(screen.getByText("Save"))
    await screen.findByText("Put the site online")
    await fireEvent.press(screen.getByLabelText("Mark achieved Publish the portfolio"))
    await screen.findByText("Achieved today")

    await screen.unmount()
    const reloaded = await renderPlanner()
    await fireEvent.press(reloaded.getByText("Stats"))
    await reloaded.findByText("You reached 1 goal this year")
    expect(reloaded.getByText("You completed 1 todo this year")).toBeTruthy()
    await fireEvent.press(reloaded.getByLabelText(/, 2 completed$/))
    expect(reloaded.getByText("Publish the portfolio")).toBeTruthy()
    expect(reloaded.getByText("Draft the About page")).toBeTruthy()

    await fireEvent.press(reloaded.getByText("Goals"))
    await fireEvent.press(reloaded.getByLabelText("Reopen Publish the portfolio"))
    await reloaded.findByLabelText("Mark achieved Publish the portfolio")
    await fireEvent.press(reloaded.getByText("Stats"))
    expect(reloaded.getByText("You reached 0 goals this year")).toBeTruthy()
    expect(reloaded.getByText("You completed 1 todo this year")).toBeTruthy()
    expect(values.get("notes-cache")).toBe("{}")
    await reloaded.unmount()
  })

  it("groups todos by due date, and shows when they were completed", async () => {
    values.clear()
    view = "todo"
    const screen = await renderPlanner()
    await screen.findByText("No open todos.")
    await fireEvent.press(screen.getByLabelText("Add todo"))
    await fireEvent.changeText(screen.getByLabelText("Title"), "Taxes")
    await fireEvent.press(screen.getByText("Add todo"))
    await screen.findByLabelText("Edit Taxes")
    expect(screen.queryByText("No date")).toBeNull()

    async function setDue(current: string, day: string) {
      await fireEvent.press(await screen.findByLabelText("Edit Taxes"))
      await fireEvent.press(screen.getByLabelText(current))
      await fireEvent.press(screen.getAllByText(day).at(-1)!)
      await fireEvent.press(screen.getByText("Save"))
      await screen.findByLabelText("Edit Taxes")
    }
    await setDue("Set due date", "Today")
    await screen.findByText("Today")
    await setDue("Due date, Today", "Tomorrow")
    await screen.findByText("Upcoming")
    expect(screen.queryByText("Today")).toBeNull()

    await fireEvent.press(screen.getByLabelText("Edit Taxes"))
    await fireEvent.changeText(screen.getByLabelText("Title"), "Discarded")
    await fireEvent(screen.getByLabelText("Title"), "keyPress", { nativeEvent: { key: "Escape" } })
    await fireEvent.press(screen.getByLabelText("Complete Taxes"))
    await fireEvent.press(await screen.findByText("Completed (1)"))
    expect(screen.getByText("Completed today")).toBeTruthy()
    await screen.unmount()
    values.clear()
    values.set("notes-cache", "{}")
  })

  it("keeps goals in folders, and shows completed ones on request", async () => {
    values.clear()
    view = "goal"
    let screen = await renderPlanner()
    await fireEvent.press(await screen.findByLabelText("Add folder"))
    await fireEvent.changeText(screen.getByLabelText("Folder name"), "Work")
    await fireEvent(screen.getByLabelText("Folder name"), "submitEditing")
    await fireEvent.press(await screen.findByLabelText("Options for folder Work"))
    await fireEvent.press(screen.getAllByText("Add goal")[0])
    await fireEvent.changeText(screen.getByLabelText("Title"), "Publish")
    await fireEvent(screen.getByLabelText("Title"), "submitEditing")
    await screen.findByLabelText("Work, 1 open")

    await fireEvent.press(screen.getByLabelText("Work, 1 open"))
    expect(screen.queryByLabelText("Edit Publish")).toBeNull()
    await fireEvent.press(screen.getByLabelText("Work, 1 open"))
    expect(screen.getByLabelText("Edit Publish")).toBeTruthy()

    await fireEvent.press(screen.getByLabelText("Mark achieved Publish"))
    await screen.findByLabelText("Work, 0 open")
    expect(screen.getByText("Achieved today")).toBeTruthy()
    await screen.unmount()

    const [key, record] = [...values].find(([, value]) => value.includes("Publish"))!
    const { item, ...rest } = JSON.parse(record)
    values.set(key, JSON.stringify({ ...rest, item: { ...item, completedAt: "2020-01-01T12:00:00.000Z" } }))
    screen = await renderPlanner()
    await screen.findByLabelText("Work, 0 open")
    expect(screen.queryByLabelText("Edit Publish")).toBeNull()
    await fireEvent.press(screen.getByLabelText("Goal view options"))
    await fireEvent.press(screen.getByText("Show completed"))
    expect(screen.getByLabelText("Edit Publish")).toBeTruthy()

    await fireEvent.press(screen.getByLabelText("Options for folder Work"))
    await fireEvent.press(screen.getByText("Delete"))
    await waitFor(() => expect(screen.queryByText("Work")).toBeNull())
    expect(screen.getByLabelText("Edit Publish")).toBeTruthy()
    await screen.unmount()
    values.clear()
    values.set("notes-cache", "{}")
  })

  it("opens the view in the route and leaves switching to a pinned sidebar", async () => {
    view = "goal"
    permanent = true
    const screen = await renderPlanner()
    await screen.findByLabelText("Add goal")
    expect(screen.getByText("Goals")).toBeTruthy()
    expect(screen.queryByText("Todos")).toBeNull()
    await screen.unmount()
  })

  it("lets you choose between conflicting edits, and deletes items", async () => {
    view = "todo"
    permanent = false
    const key = "memoneo:planner:todo:dentist"
    const item = { id: "dentist", type: "todo", title: "Call dentist", createdAt: "2026-01-01", completedAt: null }
    values.set("memoneo:planner:owner", "user-1")
    values.set(key, JSON.stringify({ item, base: item, baseVersion: 2, ownerId: "user-1", conflict: { title: "Book dentist" } }))
    const screen = await renderPlanner()

    await screen.findByText("Edited on two devices")
    expect(screen.getByText("Title: Book dentist")).toBeTruthy()
    await fireEvent.press(screen.getByLabelText("Use this device’s version of Call dentist"))
    await fireEvent.press(await screen.findByLabelText("Edit Book dentist"))
    expect(screen.queryByText("Edited on two devices")).toBeNull()

    await fireEvent.press(screen.getByLabelText("More"))
    await fireEvent.press(screen.getByLabelText("Delete Book dentist"))
    await screen.findByText("No open todos.")
    // The marker stays until the server knows about the deletion.
    expect(JSON.parse(values.get(key)!).deleted).toBe(true)
  })
})
