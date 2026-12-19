import axios from "axios"

// Require an explicit boolean: old servers may return HTML or another payload.
export async function supportsTranscription(url: string): Promise<boolean> {
  try {
    const response = await axios.get(url, { timeout: 5000 })
    return response.data?.transcription === true
  } catch {
    return false
  }
}
