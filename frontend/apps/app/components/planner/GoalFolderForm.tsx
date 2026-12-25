import { useState } from "react"
import { TextInput, View } from "react-native"

import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"

type GoalFolderFormProps = {
  initialTitle?: string
  submitLabel: string
  disabled: boolean
  onSubmit: (title: string) => void
  onCancel: () => void
}

export function GoalFolderForm({ initialTitle = "", submitLabel, disabled, onSubmit, onCancel }: GoalFolderFormProps) {
  const { t } = useI18n()
  const [title, setTitle] = useState(initialTitle)
  const submitDisabled = disabled || !title.trim()

  function submit() {
    if (!submitDisabled) onSubmit(title)
  }

  return (
    <View className="my-2 flex-row items-center gap-2 rounded-xl border border-border px-3 py-2">
      <TextInput
        accessibilityLabel={t("planner.folderName")}
        autoFocus
        className="min-w-0 flex-1 p-0 text-base font-medium text-foreground web:outline-none"
        placeholder={t("planner.folderName")}
        placeholderTextColor="#71717a"
        returnKeyType="done"
        submitBehavior="submit"
        value={title}
        onChangeText={setTitle}
        onKeyPress={event => {
          if (event.nativeEvent.key === "Escape") onCancel()
        }}
        onSubmitEditing={submit}
      />
      <Button size="sm" variant="ghost" onPress={onCancel}><MText className="text-sm">{t("common.cancel")}</MText></Button>
      <Button size="sm" disabled={submitDisabled} onPress={submit}><MText className="text-sm">{submitLabel}</MText></Button>
    </View>
  )
}
