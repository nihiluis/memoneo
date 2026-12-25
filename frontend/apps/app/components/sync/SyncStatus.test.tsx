import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Sync } from "@/lib/sync/state"
import { testingLibrary } from "../../test/react-native-testing"

const push = vi.fn()
const retry = vi.fn()
let sync: Sync
vi.doMock("lucide-react-native", () => ({ Cloud: () => null, CloudAlert: () => null, CloudOff: () => null }))
vi.doMock("expo-router", () => ({ useRouter: () => ({ push }) }))
vi.doMock("./SyncProvider", () => ({ useSync: () => sync }))
const { SyncStatus } = await import("./SyncStatus")
const { fireEvent, render } = testingLibrary

describe("SyncStatus", () => {
  beforeEach(() => { vi.clearAllMocks() })

  it("explains how each section syncs while connected", async () => {
    sync = { state: "connected", isSyncing: false, retry }
    const planner = await render(<SyncStatus section="planner" />)
    expect(planner.getByText("Planner syncs automatically")).toBeTruthy()
    await planner.unmount()
    const notes = await render(<SyncStatus section="notes" />)
    expect(notes.getByText("Notes sync when you choose Sync")).toBeTruthy()
    expect(notes.queryByText("Retry")).toBeNull()
  })

  it("retries a failed sync", async () => {
    sync = { state: "failed", isSyncing: false, retry }
    const result = await render(<SyncStatus />)
    expect(result.getByText("Changes are saved on this device")).toBeTruthy()
    await fireEvent.press(result.getByText("Retry"))
    expect(retry).toHaveBeenCalled()
  })

  it("links to login when signed out", async () => {
    sync = { state: "signedOut", isSyncing: false }
    const result = await render(<SyncStatus />)
    await fireEvent.press(result.getByText("Sign in"))
    expect(push).toHaveBeenCalledWith("/auth/login")
  })
})
