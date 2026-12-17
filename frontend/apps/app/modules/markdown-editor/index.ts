// Metro picks MarkdownDecorator.android.tsx on Android; everywhere else
// (iOS, web, tests) the decorator is a plain View.
export { MarkdownDecorator } from "./src/MarkdownDecorator"
export type {
  MarkdownDecoratorProps,
  MarkdownDecoratorRef,
  MarkdownFormats,
  MarkdownStyle,
} from "./src/MarkdownEditor.types"
