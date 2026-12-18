import {
  Bold,
  Heading,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Strikethrough,
  TextQuote,
} from "lucide-react-native"
import { StyleSheet, View, type LayoutChangeEvent } from "react-native"

import type {
  MarkdownFormat,
  MarkdownFormats,
} from "@/modules/markdown-editor"

import { ToolbarButton } from "./ToolbarButton"
import { MARKDOWN_TOOLBAR_GAP } from "./editorInsets"

const HEADING_ICONS = [Heading, Heading1, Heading2, Heading3]

type MarkdownToolbarProps = {
  formats: MarkdownFormats
  bottomInset: number
  onLayout?: (event: LayoutChangeEvent) => void
  onToggleFormat: (format: MarkdownFormat) => void
}

export function MarkdownToolbar({
  formats,
  bottomInset,
  onLayout,
  onToggleFormat,
}: MarkdownToolbarProps) {
  const HeadingIcon = HEADING_ICONS[formats.heading] ?? Heading
  const buttons = [
    { format: "bold", label: "Bold", Icon: Bold, active: formats.bold },
    { format: "italic", label: "Italic", Icon: Italic, active: formats.italic },
    {
      format: "strikethrough",
      label: "Strikethrough",
      Icon: Strikethrough,
      active: formats.strikethrough,
    },
    {
      format: "heading",
      label: "Heading",
      Icon: HeadingIcon,
      active: formats.heading > 0,
    },
    {
      format: "blockquote",
      label: "Quote",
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
      <View className="flex-row items-center justify-center gap-1 rounded-full border border-border bg-muted px-4 py-2">
        {buttons.map(({ format, label, Icon, active }) => (
          <ToolbarButton
            key={format}
            accessibilityLabel={label}
            active={active}
            onPress={() => onToggleFormat(format)}>
            <Icon size={18} color={active ? "#f8fafc" : "#a1a1aa"} />
          </ToolbarButton>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  toolbar: {
    position: "absolute",
    right: 0,
    left: 0,
    zIndex: 1,
  },
})
