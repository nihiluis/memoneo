import {
  Bold,
  Heading,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Mic,
  Square,
  Strikethrough,
  TextQuote,
  X,
} from "lucide-react-native"
import {
  ActivityIndicator,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from "react-native"

import type {
  MarkdownFormat,
  MarkdownFormats,
} from "@/modules/markdown-editor"

import { useI18n } from "@/lib/i18n"
import type { PaletteName } from "@/lib/theme/palette"

import { RecordingTimer } from "./RecordingTimer"
import { ToolbarButton } from "./ToolbarButton"
import { MARKDOWN_TOOLBAR_GAP } from "./editorInsets"
import type { DictationStatus } from "./useDictation"

const HEADING_ICONS = [Heading, Heading1, Heading2, Heading3]

type MarkdownToolbarProps = {
  formats: MarkdownFormats
  bottomInset: number
  color: PaletteName
  onLayout?: (event: LayoutChangeEvent) => void
  onToggleFormat: (format: MarkdownFormat) => void
  /** Hides the dictation button when false. */
  canDictate: boolean
  dictationStatus: DictationStatus
  onDictate: () => void
  onCancelDictation: () => void
}

export function MarkdownToolbar({
  formats,
  bottomInset,
  color,
  onLayout,
  onToggleFormat,
  canDictate,
  dictationStatus,
  onDictate,
  onCancelDictation,
}: MarkdownToolbarProps) {
  const { t } = useI18n()
  const HeadingIcon = HEADING_ICONS[formats.heading] ?? Heading
  const buttons = [
    { format: "bold", label: t("editor.bold"), Icon: Bold, active: formats.bold },
    { format: "italic", label: t("editor.italic"), Icon: Italic, active: formats.italic },
    {
      format: "strikethrough",
      label: t("editor.strikethrough"),
      Icon: Strikethrough,
      active: formats.strikethrough,
    },
    {
      format: "heading",
      label: t("editor.heading"),
      Icon: HeadingIcon,
      active: formats.heading > 0,
    },
    {
      format: "blockquote",
      label: t("editor.quote"),
      Icon: TextQuote,
      active: formats.blockquote,
    },
  ] as const

  return (
    <View
      className="items-center px-4"
      onLayout={onLayout}
      pointerEvents="box-none"
      style={[styles.toolbar, { bottom: bottomInset + MARKDOWN_TOOLBAR_GAP }]}
    >
      <View className="flex-row items-center justify-center gap-1 rounded-[18px] border border-border bg-background px-2 py-2" style={styles.bar}>
        {buttons.map(({ format, label, Icon, active }) => (
          <ToolbarButton
            key={format}
            accessibilityLabel={label}
            active={active}
            color={color}
            onPress={() => onToggleFormat(format)}>
            <Icon size={18} color={active ? "#ffffff" : "#8b8b97"} />
          </ToolbarButton>
        ))}
        {canDictate && (
          <>
            <View className="mx-1 h-6 w-px bg-border" />
            {dictationStatus !== "idle" && (
              <ToolbarButton
                accessibilityLabel={t("editor.cancelDictation")}
                color={color}
                onPress={onCancelDictation}>
                <X size={18} color="#8b8b97" />
              </ToolbarButton>
            )}
            {dictationStatus === "recording" && <RecordingTimer />}
            <ToolbarButton
              accessibilityLabel={
                dictationStatus === "recording" ? t("editor.stopDictation") : t("editor.dictate")
              }
              active={dictationStatus === "recording"}
              color="red"
              disabled={dictationStatus === "transcribing"}
              onPress={onDictate}>
              {dictationStatus === "transcribing" ? (
                <ActivityIndicator size="small" color="#8b8b97" />
              ) : dictationStatus === "recording" ? (
                <Square size={14} color="#ffffff" fill="#ffffff" />
              ) : (
                <Mic size={18} color="#8b8b97" />
              )}
            </ToolbarButton>
          </>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    boxShadow: "0px 10px 30px rgba(0, 0, 0, 0.13)",
  },
  toolbar: {
    position: "absolute",
    right: 0,
    left: 0,
    zIndex: 1,
  },
})
