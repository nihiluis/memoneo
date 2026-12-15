import axios from "axios"
import { afterEach, expect, it, vi } from "vitest"
import { uploadRecording } from "./upload.web"
vi.mock("../settings/urls", () => ({
  getTranscribeUrl: (path: string) => `https://transcribe.test${path}`,
}))
vi.mock("axios", () => ({
  default: { post: vi.fn().mockResolvedValue({ data: {} }) },
}))
afterEach(() => vi.unstubAllGlobals())
it("uploads a browser blob and lets the browser set the multipart boundary", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue({
        blob: async () => new Blob(["audio"], { type: "audio/webm" }),
      })
  )
  await uploadRecording("job-id", "blob:recording", "token-1")
  const [url, form, config] = vi.mocked(axios.post).mock.calls[0]
  expect(url).toBe("https://transcribe.test/transcribe/job-id")
  const file = (form as FormData).get("file") as File
  expect(file.name).toBe("recording.webm")
  expect(file.type).toBe("audio/webm")
  expect(await file.text()).toBe("audio")
  expect(config?.headers).toEqual({ Authorization: "Bearer token-1" })
})
