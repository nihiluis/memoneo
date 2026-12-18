import axios from "axios"
import { getTranscribeUrl } from "../settings/urls"
export async function uploadRecording(id: string, uri: string, token: string) {
  const form = new FormData()
  // React Native multipart uploads use a local URI instead of a browser Blob.
  // @ts-expect-error React Native's FormData accepts URI descriptors.
  form.append("file", { name: "recording.m4a", uri, type: "audio/x-m4a" })
  return axios.post(getTranscribeUrl(`/transcribe/${id}`), form, {
    headers: {
      "Content-Type": "multipart/form-data",
      Authorization: `Bearer ${token}`,
    },
    timeout: 120000,
  })
}
