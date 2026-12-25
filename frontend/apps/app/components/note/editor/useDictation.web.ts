import { useEffect, useRef, useState } from "react"

import { Alert } from "@/lib/alert"
import { t } from "@/lib/i18n"
import { useTranscriptionAvailable } from "@/lib/transcribe/useTranscriptionAvailable"
import { transcribe } from "@/lib/transcribe"

export type DictationStatus = "idle" | "recording" | "transcribing"

type Recording = { recorder: MediaRecorder; chunks: Blob[] }

function stopRecording({ recorder }: Recording) {
  if (recorder.state !== "inactive") recorder.stop()
  recorder.stream.getTracks().forEach(track => track.stop())
}

/**
 * Records a voice memo and turns it into text with the transcription server.
 * `stop` resolves to the text, or undefined when there is none or the
 * dictation was cancelled meanwhile. Transcribing needs a login, so
 * `available` requires a login and confirmed backend support.
 */
export function useDictation() {
  const available = useTranscriptionAvailable()
  const recording = useRef<Recording | null>(null)
  const [status, setStatus] = useState<DictationStatus>("idle")
  // Bumped to drop a transcription in progress.
  const session = useRef(0)

  useEffect(
    () => () => {
      session.current++
      if (recording.current) stopRecording(recording.current)
    },
    []
  )

  async function start() {
    if (!available) return
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        throw new Error(t("editor.dictationBrowserUnsupported"))
      }
      const media = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find(type => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(
        media,
        mimeType ? { mimeType } : undefined
      )
      const chunks: Blob[] = []
      recorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data)
      }
      recording.current = { recorder, chunks }
      recorder.start()
      setStatus("recording")
    } catch (error) {
      Alert.alert(t("editor.recordingFailedTitle"), String(error))
    }
  }

  async function stop(): Promise<string | undefined> {
    const active = recording.current
    if (!active) return
    recording.current = null
    const current = ++session.current
    setStatus("transcribing")
    // The last chunk arrives before the stop event.
    const stopped = new Promise(resolve =>
      active.recorder.addEventListener("stop", resolve, { once: true })
    )
    stopRecording(active)
    await stopped
    const uri = URL.createObjectURL(
      new Blob(active.chunks, { type: active.recorder.mimeType })
    )
    try {
      const text = await transcribe(uri)
      return current === session.current ? text : undefined
    } catch (error) {
      if (current === session.current) {
        Alert.alert(t("editor.transcriptionFailedTitle"), String(error))
      }
    } finally {
      if (current === session.current) setStatus("idle")
      URL.revokeObjectURL(uri)
    }
  }

  async function cancel() {
    session.current++
    setStatus("idle")
    if (recording.current) stopRecording(recording.current)
    recording.current = null
  }

  return { available, status, start, stop, cancel }
}
