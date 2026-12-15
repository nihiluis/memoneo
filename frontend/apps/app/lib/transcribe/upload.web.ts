import axios from "axios"
import { getTranscribeUrl } from "../settings/urls"
export async function uploadRecording(id: string, uri: string, token: string) {
  const blob = await (await fetch(uri)).blob()
  const extension = blob.type.includes("mp4")
    ? "m4a"
    : blob.type.includes("ogg")
    ? "ogg"
    : "webm"
  const form = new FormData()
  form.append("file", blob, `recording.${extension}`)
  // The browser sets the multipart Content-Type (with its boundary) itself.
  return axios.post(getTranscribeUrl(`/transcribe/${id}`), form, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 120000,
  })
}
