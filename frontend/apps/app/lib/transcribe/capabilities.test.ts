import axios from "axios"
import { beforeEach, expect, it, vi } from "vitest"
import { supportsTranscription } from "./capabilities"

vi.mock("axios", () => ({ default: { get: vi.fn() } }))
const get = vi.mocked(axios.get)
beforeEach(() => {
  get.mockReset()
})

it("requires explicit backend support", async () => {
  get.mockResolvedValue({ data: { transcription: true } })
  await expect(supportsTranscription("https://server/transcribe/capabilities")).resolves.toBe(true)
  expect(get).toHaveBeenCalledWith("https://server/transcribe/capabilities", { timeout: 5000 })
})

it.each([false, "true", 1, null, undefined])("rejects an unsupported capability: %s", async transcription => {
  get.mockResolvedValue({ data: { transcription } })
  await expect(supportsTranscription("/transcribe/capabilities")).resolves.toBe(false)
})

it.each([null, "<!doctype html>", {}])("hides transcription for old or malformed responses: %s", async data => {
  get.mockResolvedValue({ data })
  await expect(supportsTranscription("/transcribe/capabilities")).resolves.toBe(false)
})

it("hides transcription when discovery fails", async () => {
  get.mockRejectedValue(new Error("unavailable"))
  await expect(supportsTranscription("/transcribe/capabilities")).resolves.toBe(false)
})
