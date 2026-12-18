import { requireNativeView } from "expo"

import type { MarkdownDecoratorProps } from "./MarkdownEditor.types"

export const MarkdownDecorator =
  requireNativeView<MarkdownDecoratorProps>("MarkdownEditor")
