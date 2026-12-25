import { useEffect, useState } from "react"
import { X } from "lucide-react-native"
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from "react-native"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { readTransferNote } from "@/lib/notes/sync"
import type { TransferNote } from "@/lib/notes/transfer"

type PreviewResult = { note: TransferNote } & ({ text: string } | { error: true })

export function TransferNotePreview({
  note,
  onClose,
}: {
  note: TransferNote
  onClose: () => void
}) {
  const { t } = useI18n()
  const [result, setResult] = useState<PreviewResult>()

  useEffect(() => {
    if (note.source === "local") return

    let active = true
    void readTransferNote(note).then(
      text => {
        if (active) setResult({ note, text })
      },
      () => {
        if (active) setResult({ note, error: true })
      }
    )
    return () => {
      active = false
    }
  }, [note])

  const currentResult = result?.note === note ? result : undefined
  const remoteText = currentResult && "text" in currentResult ? currentResult.text : undefined
  const text = note.source === "local" ? note.body : remoteText

  return (
    <Modal transparent onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-black/50 p-4">
        <Pressable
          accessible={false}
          tabIndex={-1}
          onPress={onClose}
          className="absolute inset-0"
        />
        <View
          accessibilityViewIsModal
          className="h-[75%] w-full max-w-2xl overflow-hidden rounded-xl border border-border bg-background"
        >
          <View className="min-h-12 flex-row items-center gap-3 border-b border-border py-2 pl-4 pr-2">
            <View className="min-w-0 flex-1">
              <MText accessibilityRole="header" numberOfLines={2} className="font-semibold">
                {note.title}
              </MText>
              {!!note.path && (
                <MText numberOfLines={1} className="text-xs text-muted-foreground">
                  {note.path}
                </MText>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("transfer.closePreview")}
              onPress={onClose}
              className="h-10 w-10 items-center justify-center rounded-md hover:bg-muted"
            >
              <X size={20} color="#71717a" />
            </Pressable>
          </View>
          <ScrollView className="flex-1" contentContainerClassName="p-4">
            {text !== undefined ? (
              <MText selectable className="text-sm leading-6">
                {text.trim() ? text : t("transfer.noteEmpty")}
              </MText>
            ) : currentResult && "error" in currentResult ? (
              <MText accessibilityRole="alert" className="text-sm text-muted-foreground">
                {t("transfer.previewError")}
              </MText>
            ) : (
              <ActivityIndicator accessibilityLabel={t("transfer.loadingPreview")} />
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}
