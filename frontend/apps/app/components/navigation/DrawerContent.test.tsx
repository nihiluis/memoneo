import { atom, createStore, Provider } from "jotai"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { PlannerItem } from "@/lib/planner/items"
import { testingLibrary } from "../../test/react-native-testing"

vi.doMock("lucide-react-native", () => ({
  CalendarCheck: () => null, CalendarDays: () => null, ChartNoAxesColumn: () => null, ListChecks: () => null, ListTodo: () => null,
  NotebookText: () => null, Settings: () => null, Target: () => null,
}))

let segments = ["(tabs)"]
let view: string | undefined
let items: PlannerItem[] = []
const navigate = vi.fn()
const push = vi.fn()
const setParams = vi.fn()
const closeDrawer = vi.fn()
const { Platform, Text, View } = await import("react-native")
vi.doMock("expo-router", () => ({
  useGlobalSearchParams: () => ({ view }),
  useRouter: () => ({ navigate, setParams, push }),
  useSegments: () => segments,
}))
vi.doMock("./appDrawerContext", () => ({ useAppDrawer: () => ({ closeDrawer }) }))
vi.doMock("@/components/ui/SafeAreaView", () => ({ SafeAreaView: View }))
vi.doMock("@/lib/notes/state", () => ({ selectedNoteIdAtom: atom("note-1") }))
vi.doMock("@/lib/planner/query", () => ({ usePlannerItemsQuery: () => ({ data: items }) }))
vi.doMock("./DrawerNoteTreeList", () => ({ DrawerNoteTreeList: () => <Text>Note tree</Text> }))
vi.doMock("@/components/sync/SyncStatus", () => ({ SyncStatus: ({ section }: { section: string }) => <Text>{`Sync status: ${section}`}</Text> }))
vi.doMock("./DrawerActions", () => ({ DrawerActions: () => <Text>Note actions</Text> }))
vi.doMock("./WebFileActions", () => ({ WebFileActions: () => <Text>Voice recordings</Text> }))
const { DrawerContent } = await import("./DrawerContent")
const { fireEvent, render } = testingLibrary

const noteContent = ["Note tree", "Note actions", "Voice recordings"]
const item = (id: string, type: PlannerItem["type"], completedAt: string | null = null): PlannerItem =>
  ({ id, type, title: id, createdAt: "2026-01-01", completedAt })
const renderDrawer = () =>
  render(<Provider store={createStore()}><DrawerContent onOpenNoteOptions={vi.fn()} /></Provider>)

describe("DrawerContent", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    segments = ["(tabs)"]
    view = undefined
    Platform.OS = "ios"
  })

  it("keeps note content outside the planner and links to the planner", async () => {
    for (const route of [["(tabs)"], ["(tabs)", "settings"]]) {
      segments = route
      const result = await renderDrawer()
      for (const text of noteContent) expect(result.getByText(text)).toBeTruthy()
      expect(result.getByText("Sync status: notes")).toBeTruthy()
      expect(result.queryByText("Goals")).toBeNull()
      await fireEvent.press(result.getByLabelText("Planner"))
      expect(navigate).toHaveBeenLastCalledWith("/planner")
      await result.unmount()
    }
  })

  it("shows planner views with open counts instead of notes on the planner", async () => {
    segments = ["(tabs)", "planner"]
    view = "goal"
    items = [item("a", "todo"), item("b", "todo"), item("c", "todo", "2026-01-02"), item("d", "goal")]
    const result = await renderDrawer()
    for (const text of noteContent) expect(result.queryByText(text)).toBeNull()
    expect(result.getByLabelText("Settings")).toBeTruthy()
    expect(result.getByText("Sync status: planner")).toBeTruthy()
    expect(result.getByLabelText("Today, 0 open")).toBeTruthy()
    expect(result.getByLabelText("To-dos, 2 open")).toBeTruthy()
    expect(result.getByLabelText("Goals, 1 open").props.accessibilityState.selected).toBe(true)
    await fireEvent.press(result.getByLabelText("Stats"))
    expect(setParams).toHaveBeenCalledWith({ view: "stats" })
    expect(closeDrawer).toHaveBeenCalled()

    Platform.OS = "web"
    await fireEvent.press(result.getByLabelText("Stats"))
    expect(push).toHaveBeenCalledWith({ pathname: "/planner", params: { view: "stats" } })
  })

  it("returns to the selected note", async () => {
    segments = ["(tabs)", "planner"]
    const native = await renderDrawer()
    await fireEvent.press(native.getByLabelText("Notes"))
    expect(navigate).toHaveBeenLastCalledWith("/")
    await native.unmount()

    Platform.OS = "web"
    const web = await renderDrawer()
    await fireEvent.press(web.getByLabelText("Notes"))
    expect(navigate).toHaveBeenLastCalledWith({ pathname: "/", params: { note: "note-1" } })
  })
})
