import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"

import { testingLibrary } from "../../test/react-native-testing"

const values = new Map<string, string>([["notes-cache", "{}"]])
const storage = {
  getAllKeys: async () => [...values.keys()],
  multiGet: async (keys: string[]) => keys.map(key => [key, values.get(key) ?? null]),
  getItem: async (key: string) => values.get(key) ?? null,
  setItem: async (key: string, value: string) => { values.set(key, value) },
}

vi.doMock("lucide-react-native", () => ({ Menu: () => null }))
vi.doMock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }))
vi.doMock("@react-native-async-storage/async-storage", () => ({ default: storage }))
vi.doMock("@/components/navigation/AppDrawer", () => ({ useAppDrawer: () => ({ openDrawer: vi.fn() }) }))
vi.doMock("@/components/ui/SafeAreaView", async () => ({
  SafeAreaView: (await import("react-native")).View,
}))

const { PlannerScreen } = await import("./PlannerScreen")
const { fireEvent, render } = testingLibrary

function renderPlanner() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><PlannerScreen /></QueryClientProvider>)
}

describe("PlannerScreen", () => {
  it("adds items, moves them between views, and counts and reopens completions after reload", async () => {
    const screen = await renderPlanner()

    await fireEvent.changeText(await screen.findByLabelText("New to-do"), "Draft the About page")
    await fireEvent.press(screen.getByLabelText("Add to-do"))
    await fireEvent.press(await screen.findByLabelText("Complete Draft the About page"))

    await fireEvent.press(screen.getByText("Goals"))
    await fireEvent.changeText(screen.getByLabelText("New goal"), "Publish the portfolio")
    await fireEvent.press(screen.getByLabelText("Add goal"))
    await fireEvent.press(await screen.findByLabelText("Edit Publish the portfolio"))
    await fireEvent.changeText(screen.getByLabelText("Description"), "Put the site online")
    await fireEvent.press(screen.getByText("To-do"))
    await fireEvent.press(screen.getByText("Save"))
    await screen.findByText("No open goals.")

    await fireEvent.press(screen.getByText("To-dos"))
    expect(screen.getByText("Put the site online")).toBeTruthy()
    await fireEvent.press(screen.getByLabelText("Edit Publish the portfolio"))
    await fireEvent.press(screen.getByText("Goal"))
    await fireEvent.press(screen.getByText("Save"))
    await screen.findByText("No open to-dos.")
    await fireEvent.press(screen.getByText("Goals"))
    await fireEvent.press(screen.getByLabelText("Mark achieved Publish the portfolio"))
    await screen.findByText("Achieved (1)")

    await screen.unmount()
    const reloaded = await renderPlanner()
    await fireEvent.press(reloaded.getByText("Stats"))
    await reloaded.findByText("You reached 1 goal this year")
    expect(reloaded.getByText("You completed 1 to-do this year")).toBeTruthy()
    await fireEvent.press(reloaded.getByLabelText(/, 2 completed$/))
    expect(reloaded.getByText("Publish the portfolio")).toBeTruthy()
    expect(reloaded.getByText("Draft the About page")).toBeTruthy()

    await fireEvent.press(reloaded.getByText("Goals"))
    await fireEvent.press(reloaded.getByText("Achieved (1)"))
    await fireEvent.press(reloaded.getByLabelText("Reopen Publish the portfolio"))
    await reloaded.findByLabelText("Mark achieved Publish the portfolio")
    await fireEvent.press(reloaded.getByText("Stats"))
    expect(reloaded.getByText("You reached 0 goals this year")).toBeTruthy()
    expect(reloaded.getByText("You completed 1 to-do this year")).toBeTruthy()
    expect(values.get("notes-cache")).toBe("{}")
  })
})
