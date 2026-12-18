import { View } from "react-native"

import type { MarkdownDecoratorProps } from "./MarkdownEditor.types"

export function MarkdownDecorator({
  markdownStyle: _,
  onFormatsChange: _onFormatsChange,
  ref: _ref,
  ...props
}: MarkdownDecoratorProps) {
  return <View {...props} />
}
