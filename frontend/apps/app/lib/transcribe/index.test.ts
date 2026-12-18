import axios from "axios"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("axios", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

vi.mock("@/constants/env", () => ({
  API_BASE_URL: "https://api.test",
  TRANSCRIBE_BASE_URL: "https://transcribe.test",
}))

vi.mock("../auth/state", () => ({
  getStoredToken: vi.fn().mockResolvedValue("token-1"),
}))

const mockedAxios = vi.mocked(axios)

describe("transcribe api", () => {
  beforeEach(() => {
    mockedAxios.get.mockReset()
    mockedAxios.post.mockReset()
  })

  it("queues a transcription and returns the server id", async () => {
    mockedAxios.post.mockResolvedValue({
      data: {
        message: "OK",
        id: "4a622bee-fbf3-43fb-af61-7f4d535db5a7",
        status: "QUEUED",
      },
    })
    const { queueTranscription } = await import("./index")

    await expect(queueTranscription("existing-id", "file:///record.m4a")).resolves.toBe(
      "4a622bee-fbf3-43fb-af61-7f4d535db5a7"
    )
    expect(mockedAxios.post).toHaveBeenCalledWith(
      "https://transcribe.test/transcribe/existing-id",
      expect.any(FormData),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer token-1" }),
        timeout: 120000,
      })
    )
  })

  it("gets and validates a transcription result", async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        message: "OK",
        id: "4a622bee-fbf3-43fb-af61-7f4d535db5a7",
        status: "COMPLETED",
        text: "Transcript",
      },
    })
    const { getTranscription } = await import("./index")

    await expect(getTranscription("job-1")).resolves.toMatchObject({
      status: "COMPLETED",
      text: "Transcript",
    })
    expect(mockedAxios.get).toHaveBeenCalledWith(
      "https://transcribe.test/transcribe/job-1",
      expect.objectContaining({ headers: { Authorization: "Bearer token-1" } })
    )
  })

  it("refuses to transcribe without a login", async () => {
    const { getStoredToken } = await import("../auth/state")
    vi.mocked(getStoredToken).mockResolvedValueOnce(null)
    const { getTranscription } = await import("./index")

    await expect(getTranscription("job-1")).rejects.toThrow("Log in")
    expect(mockedAxios.get).not.toHaveBeenCalled()
  })
})
