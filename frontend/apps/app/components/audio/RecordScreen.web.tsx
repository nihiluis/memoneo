import { useEffect, useState } from "react"
import { useLocalSearchParams, useRouter } from "expo-router"
import { useQueryClient } from "@tanstack/react-query"
import { ScrollView, View } from "react-native"
import {
  getRecordMetadata,
  getRecording,
  updateMetadata,
  deleteRecordFile,
} from "@/lib/audio/file.web"
import type { RecordFileDataWithMetadata } from "@/lib/audio/file"
import { useTranscriptionAvailable } from "@/lib/transcribe/useTranscriptionAvailable"
import { pollTranscription, queueTranscription } from "@/lib/transcribe"
import { createLocalNote } from "@/lib/notes/local"
import { NOTES_LOCAL_QUERY_KEY } from "@/lib/notes/query"
import { downloadBlob } from "@/lib/web/download"
import { Alert } from "@/lib/alert"
import { useI18n } from "@/lib/i18n"
import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"

export default function RecordScreen() {
  const { recordId } = useLocalSearchParams<{ recordId: string }>()
  // Remount per record so state starts fresh instead of being reset in an effect.
  return <RecordScreenContent key={recordId} recordId={recordId} />
}

function RecordScreenContent({ recordId }: { recordId: string }) {
  const { t } = useI18n()
  const transcriptionAvailable = useTranscriptionAvailable()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [record, setRecord] = useState<RecordFileDataWithMetadata | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    let cancelled = false
    let uri: string | undefined
    void getRecordMetadata(recordId)
      .then(value => {
        uri = value.uri
        if (cancelled) URL.revokeObjectURL(uri)
        else setRecord(value)
      })
      .catch(error => {
        if (!cancelled) setError(String(error))
      })
    return () => {
      cancelled = true
      if (uri) URL.revokeObjectURL(uri)
    }
  }, [recordId])
  async function transcribe() {
    if (!record || busy || !transcriptionAvailable) return
    setBusy(true)
    setError("")
    let id = record.metadata.transcribe.id
    try {
      id = await queueTranscription(id, record.uri)
      const queued = { transcribe: { id, status: "QUEUED" as const, text: "" } }
      await updateMetadata(record.filename, queued)
      setRecord({ ...record, metadata: queued })
      const result = await pollTranscription(id)
      const metadata = {
        transcribe: { id, status: result.status, text: result.text ?? "" },
      }
      await updateMetadata(record.filename, metadata)
      setRecord({ ...record, metadata })
      if (result.status === "FAILED")
        setError(t("records.transcriptionFailedRetry"))
    } catch (error) {
      setError(String(error))
    } finally {
      setBusy(false)
    }
  }
  async function saveNote() {
    if (!record || busy) return
    setBusy(true)
    try {
      await createLocalNote(record.title, record.metadata.transcribe.text)
      await queryClient.invalidateQueries({ queryKey: NOTES_LOCAL_QUERY_KEY })
      setSaved(true)
    } catch (error) {
      setError(String(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <ScrollView className="flex-1 bg-background p-6">
      <View className="mx-auto w-full max-w-3xl gap-4">
        <Button variant="ghost" onPress={() => router.replace("/records")}>
          <MText>{t("records.backToRecordings")}</MText>
        </Button>
        {error && (
          <MText accessibilityRole="alert" className="text-red-500">
            {error}
          </MText>
        )}
        {record && (
          <>
            <MText className="text-3xl font-bold">{record.title}</MText>
            <MText>{record.dateString}</MText>
            <audio
              aria-label={t("records.playbackLabel")}
              controls
              src={record.uri}
              style={{ width: "100%" }}
            />
            <MText selectable>
              {record.metadata.transcribe.text ||
                (transcriptionAvailable
                  ? t("records.transcribeWebPrompt")
                  : t("records.playOrDownload"))}
            </MText>
            {transcriptionAvailable && (
              <Button
                isDisabled={busy}
                onPress={() => {
                  void transcribe()
                }}
              >
                <MText>{busy ? t("common.working") : t("records.transcribe")}</MText>
              </Button>
            )}
            <Button
              isDisabled={busy || saved || !record.metadata.transcribe.text}
              onPress={() => {
                void saveNote()
              }}
            >
              <MText>{saved ? t("records.noteSaved") : t("records.saveTranscriptAsNote")}</MText>
            </Button>
            <Button
              variant="outline"
              onPress={() => {
                void getRecording(record.filename)
                  .then(value =>
                    downloadBlob(
                      value.blob,
                      `${record.title}.${record.extension}`
                    )
                  )
                  .catch(error => setError(String(error)))
              }}
            >
              <MText>{t("records.downloadAudio")}</MText>
            </Button>
            <Button
              variant="danger"
              isDisabled={busy}
              onPress={() =>
                Alert.alert(t("records.deleteRecordingTitle"), record.title, [
                  { text: t("common.cancel"), style: "cancel" },
                  {
                    text: t("common.delete"),
                    style: "destructive",
                    onPress: () => {
                      void deleteRecordFile(record)
                        .then(() => router.replace("/records"))
                        .catch(error => setError(String(error)))
                    },
                  },
                ])
              }
            >
              <MText>{t("records.deleteRecording")}</MText>
            </Button>
          </>
        )}
      </View>
    </ScrollView>
  )
}
