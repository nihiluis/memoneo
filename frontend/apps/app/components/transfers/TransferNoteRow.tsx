import { Check, FileText } from "lucide-react-native"
import { Pressable, View } from "react-native"
import { MText } from "@/components/reusables/MText"
import type { TransferNote } from "@/lib/notes/transfer"

export function TransferNoteRow({
  note,
  depth,
  checked,
  disabled,
  onPress,
}: {
  note: TransferNote
  depth: number
  checked: boolean
  disabled: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={[note.title, note.path, note.location]
        .filter(Boolean)
        .join(", ")}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ paddingLeft: 12 + Math.min(depth, 8) * 14 }}
      className={`min-h-11 flex-row items-center gap-2 border-b border-border py-2 pr-3 hover:bg-muted/40 ${
        checked ? "bg-muted/40" : "bg-background"
      }`}
    >
      <View
        className={`h-5 w-5 items-center justify-center rounded border ${
          checked ? "border-foreground" : "border-border"
        }`}
      >
        {checked && <Check size={14} color="#71717a" strokeWidth={3} />}
      </View>
      <FileText size={16} color="#71717a" strokeWidth={1.5} />
      <View className="min-w-0 flex-1">
        <MText numberOfLines={1} className="text-sm">
          {note.title}
        </MText>
        <MText numberOfLines={1} className="text-xs text-muted-foreground">
          {note.location}
        </MText>
      </View>
    </Pressable>
  )
}
