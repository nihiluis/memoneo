import React from "react"
import { atom, createStore, Provider } from "jotai"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, expect, it, vi } from "vitest"
import { testingLibrary } from "../../test/react-native-testing"

vi.mock("@/lib/auth/state", () => ({ isAuthenticatedAtom: atom(false) }))
vi.mock("@/lib/settings/urls", () => ({ getTranscribeUrl: vi.fn() }))
vi.mock("./capabilities", () => ({ supportsTranscription: vi.fn() }))

const { isAuthenticatedAtom } = await import("@/lib/auth/state")
const { getTranscribeUrl } = await import("@/lib/settings/urls")
const { supportsTranscription } = await import("./capabilities")
const { useTranscriptionAvailable } = await import("./useTranscriptionAvailable")
const { renderHook, waitFor, act } = testingLibrary

beforeEach(() => {
  vi.mocked(getTranscribeUrl).mockReturnValue("https://server/transcribe/capabilities")
  vi.mocked(supportsTranscription).mockReset()
})

async function setup(authenticated: boolean) {
  const store = createStore()
  store.set(isAuthenticatedAtom, authenticated)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <Provider store={store}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </Provider>
  )
  const hook = await renderHook(useTranscriptionAvailable, { wrapper })
  return { ...hook, store }
}

it("does not offer or check transcription while logged out", async () => {
  const hook = await setup(false)
  expect(hook.result.current).toBe(false)
  expect(supportsTranscription).not.toHaveBeenCalled()
})

it("waits for confirmation, then hides on logout and when the backend changes", async () => {
  let confirm!: (value: boolean) => void
  vi.mocked(supportsTranscription).mockReturnValueOnce(new Promise(resolve => { confirm = resolve }))
  const hook = await setup(true)
  expect(hook.result.current).toBe(false)
  await act(async () => { confirm(true) })
  await waitFor(() => expect(hook.result.current).toBe(true))
  await act(async () => { hook.store.set(isAuthenticatedAtom, false) })
  expect(hook.result.current).toBe(false)
  vi.mocked(getTranscribeUrl).mockReturnValue("https://other/transcribe/capabilities")
  vi.mocked(supportsTranscription).mockResolvedValue(false)
  await act(async () => { hook.store.set(isAuthenticatedAtom, true) })
  await waitFor(() => expect(supportsTranscription).toHaveBeenCalledWith("https://other/transcribe/capabilities"))
  expect(hook.result.current).toBe(false)
})
