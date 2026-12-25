import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio"
import { File } from "expo-file-system"
import { useEffect, useRef, useState } from "react"

import { Alert } from "@/lib/alert"
import { t } from "@/lib/i18n"
import { useTranscriptionAvailable } from "@/lib/transcribe/useTranscriptionAvailable"
import { transcribe } from "@/lib/transcribe"

export type DictationStatus = "idle" | "recording" | "transcribing"

/**
 * Records a voice memo and turns it into text with the transcription server.
 * `stop` resolves to the text, or undefined when there is none or the
 * dictation was cancelled meanwhile. Transcribing needs a login, so
 * `available` requires a login and confirmed backend support.
 */
export function useDictation() {
  const available = useTranscriptionAvailable()
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const [status, setStatus] = useState<DictationStatus>("idle")
  // Bumped to drop a transcription in progress.
  const session = useRef(0)

  useEffect(
    () => () => {
      session.current++
    },
    []
  )

  async function start() {
    if (!available) return
    const permission = await AudioModule.requestRecordingPermissionsAsync()
    if (!permission.granted) {
      Alert.alert(
        t("editor.micDeniedTitle"),
        t("editor.micDeniedMessage")
      )
      return
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      await recorder.prepareToRecordAsync()
      recorder.record()
      setStatus("recording")
    } catch (error) {
      Alert.alert(t("editor.recordingFailedTitle"), String(error))
    }
  }

  async function stop(): Promise<string | undefined> {
    const current = ++session.current
    await recorder.stop()
    const uri = recorder.uri
    if (!uri) {
      setStatus("idle")
      return
    }
    setStatus("transcribing")
    try {
      const text = await transcribe(uri)
      return current === session.current ? text : undefined
    } catch (error) {
      if (current === session.current) {
        Alert.alert(t("editor.transcriptionFailedTitle"), String(error))
      }
    } finally {
      if (current === session.current) setStatus("idle")
      try {
        new File(uri).delete()
      } catch {}
    }
  }

  async function cancel() {
    session.current++
    setStatus("idle")
    if (recorder.isRecording) await recorder.stop()
  }

  return { available, status, start, stop, cancel }
}
