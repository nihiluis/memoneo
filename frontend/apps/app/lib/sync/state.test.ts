import { ApiError } from "@memoneo/shared"
import { describe, expect, it } from "vitest"

import { getSyncState } from "./state"

const connected = {
  hasToken: true, isAuthenticated: true, authError: "", online: true, synced: true, syncError: null,
}
const networkError = new Error("API request failed", { cause: new TypeError("Failed to fetch") })

describe("getSyncState", () => {
  it.each([
    ["connected", {}],
    ["connecting", { synced: false }],
    ["connecting", { isAuthenticated: false }],
    ["signedOut", { hasToken: false, isAuthenticated: false, online: false }],
    ["sessionExpired", { hasToken: false, isAuthenticated: false, authError: "expired" }],
    ["offline", { online: false, syncError: networkError }],
    ["unreachable", { isAuthenticated: false, authError: "Could not verify" }],
    ["unreachable", { syncError: networkError }],
    // The server can be fine while syncing fails, so these must not look like a lost connection.
    ["failed", { syncError: new ApiError("Server error", 500) }],
    ["failed", { syncError: new TypeError("client.getTodos is not a function") }],
  ] as const)("is %s for %o", (state, input) => {
    expect(getSyncState({ ...connected, ...input })).toBe(state)
  })
})
