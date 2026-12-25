import AudioPlayer from "@/components/audio/AudioPlayer"
import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import MView from "@/components/reusables/MView"
import MRootView from "@/components/ui/MRootView"
import {
  getRecordMetadata,
  RecordFileDataWithMetadata,
  RecordFileMetadata,
  updateMetadata,
} from "@/lib/audio/file"
import { Stack, useLocalSearchParams } from "expo-router"
import { useCallback, useEffect, useState } from "react"
import { Alert } from "@/lib/alert"
import { isAvailableAsync, shareAsync } from "expo-sharing"
import { useTranscriptionAvailable } from "@/lib/transcribe/useTranscriptionAvailable"
import { pollTranscription, queueTranscription } from "@/lib/transcribe"
import { useMutation } from "@tanstack/react-query"
import { useI18n } from "@/lib/i18n"
import { createLocalNote } from "@/lib/notes/local"

export default function RecordScreen() {
  const { recordId } = useLocalSearchParams<{ recordId?: string }>()
  // Remount per record so state starts fresh instead of being reset in an effect.
  return <RecordScreenContent key={recordId ?? ""} recordId={recordId} />
}

function RecordScreenContent({ recordId }: { recordId?: string }) {
  const { t } = useI18n()
  const transcriptionAvailable = useTranscriptionAvailable()
  const [metadata, setMetadata] = useState<RecordFileMetadata | null>(null)
  const [recordFileData, setRecordFileData] =
    useState<RecordFileDataWithMetadata | null>(null)
  const [pendingTranscription, setPendingTranscription] =
    useState<boolean>(false)

  const hasTranscript =
    metadata?.transcribe.status === "COMPLETED" &&
    metadata?.transcribe.text.length > 0

  useEffect(() => {
    if (!recordId) return

    getRecordMetadata(recordId).then(fileData => {
      setRecordFileData(fileData)
      setMetadata(fileData.metadata)
    })
  }, [recordId])

  const openRecordExternally = useCallback(async () => {
    if (!recordFileData) return

    const available = await isAvailableAsync()
    if (!available) {
      Alert.alert(t("common.error"), t("records.sharingNotAvailable"))
      return
    }

    try {
      await shareAsync(recordFileData.uri, {
        mimeType: "audio/mpeg",
        dialogTitle: t("records.openAudioFile"),
      })
    } catch (error) {
      console.error("Failed to share record", error)
      Alert.alert(t("common.error"), t("records.shareFailed"))
    }
  }, [recordFileData, t])

  const transcribeMutation = useMutation({
    mutationFn: async (uri: string) => {
      return await queueTranscription(metadata?.transcribe.id ?? "", uri)
    },
  })

  const saveNoteMutation = useMutation({
    mutationFn: async () => {
      if (!recordFileData) return
      if (!hasTranscript) return
      return createLocalNote(recordFileData.title, metadata.transcribe.text)
    },
  })

  const syncMetadata = useCallback(
    async (uri: string, newMetadata: RecordFileMetadata) => {
      if (!recordFileData) return
      if (pendingTranscription) return

      await updateMetadata(uri, newMetadata)
      setMetadata(newMetadata)
    },
    [recordFileData, pendingTranscription]
  )

  const transcribeRecord = useCallback(async () => {
    if (!recordFileData) return
    if (pendingTranscription || !transcriptionAvailable) return

    try {
      const id = await transcribeMutation.mutateAsync(recordFileData.uri)

      await syncMetadata(recordFileData.uri, {
        transcribe: { id, text: "", status: "QUEUED" },
      })
      setPendingTranscription(true)

      try {
        const finalResult = await pollTranscription(id)

        await syncMetadata(recordFileData.uri, {
          transcribe: {
            id,
            text: finalResult.text ?? "",
            status: finalResult.status,
          },
        })
      } catch (error) {
        console.error("Failed to poll transcription", error)
        await syncMetadata(recordFileData.uri, {
          transcribe: {
            id,
            text: "",
            status: "error",
          },
        })
      } finally {
        setPendingTranscription(false)
      }
    } catch (error) {
      console.error("Failed to queue transcription", error)
      Alert.alert(t("common.error"), t("records.queueTranscriptionFailed"))
    }
  }, [pendingTranscription, recordFileData, syncMetadata, t, transcribeMutation, transcriptionAvailable])

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
        }}
      />
      <MRootView>
        {!recordFileData && (
          <MView className="flex-1">
            <MText className="text-muted-foreground">
              {t("records.notAvailable")}
            </MText>
          </MView>
        )}
        {recordFileData && (
          <MView className="mt-12 flex-1">
            <MView className="flex-1 gap-4">
              <MText className="text-4xl font-bold">
                {recordFileData.title}
              </MText>
              <MText className="text-lg text-muted-foreground">
                {hasTranscript
                  ? metadata.transcribe.text
                  : transcriptionAvailable
                    ? t("records.clickToTranscribe")
                    : t("records.playOrShare")}
              </MText>
            </MView>
            <MView className="gap-4">
              <AudioPlayer uri={recordFileData.uri} />
              <Button
                variant="outline"
                size="lg"
                onPress={openRecordExternally}>
                <MText>{t("records.share")}</MText>
              </Button>
              {!hasTranscript && transcriptionAvailable && (
                <Button variant="outline" size="lg" onPress={transcribeRecord}>
                  <MText>{t("records.transcribe")}</MText>
                </Button>
              )}
              {hasTranscript && (
                <Button
                  variant="outline"
                  size="lg"
                  onPress={() => saveNoteMutation.mutate()}>
                  <MText>{t("records.saveNote")}</MText>
                </Button>
              )}
              <Button variant="danger" size="lg">
                <MText>{t("common.delete")}</MText>
              </Button>
            </MView>
          </MView>
        )}
      </MRootView>
    </>
  )
}
