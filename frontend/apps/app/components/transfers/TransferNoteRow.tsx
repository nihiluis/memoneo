import { Eye, FileText, Globe } from "lucide-react-native"
import { Pressable, View } from "react-native"
import { MText } from "@/components/reusables/MText"
import type { TransferNote } from "@/lib/notes/transfer"
import { TransferCheckbox } from "./TransferCheckbox"

export function TransferNoteRow({
  note,
  depth,
  checked,
  disabled,
  onToggleSelection,
  onPreview,
}: {
  note: TransferNote
  depth: number
  checked: boolean
  disabled: boolean
  onToggleSelection: () => void
  onPreview: () => void
}) {
  const remote = note.source === "remote"
  const NoteIcon = remote ? Globe : FileText
  const noteLabel = [note.title, note.path].filter(Boolean).join(", ")

  return (
    <View
      style={{ paddingLeft: 4 + Math.min(depth, 8) * 14 }}
      className={`min-h-10 flex-row items-center border-b border-border ${
        checked ? "bg-muted/40" : "bg-background"
      }`}
    >
      <TransferCheckbox
        label={`Select ${noteLabel}`}
        checked={checked}
        disabled={disabled}
        onPress={onToggleSelection}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Preview ${noteLabel}${remote ? ", remote only" : ""}`}
        onPress={onPreview}
        className="min-h-10 min-w-0 flex-1 flex-row items-center gap-2 rounded-md pl-2 pr-3 hover:bg-muted/40"
      >
        <NoteIcon size={16} color="#71717a" strokeWidth={1.5} />
        <MText numberOfLines={1} className="flex-1 text-sm">
          {note.title}
        </MText>
        <Eye size={16} color="#71717a" strokeWidth={1.5} />
      </Pressable>
    </View>
  )
}
