import { ChevronDown, ChevronRight, Folder, FolderOpen } from "lucide-react-native"
import { Pressable } from "react-native"
import { MText } from "@/components/reusables/MText"

export function TransferFolderRow({
  name,
  path,
  depth,
  expanded,
  onPress,
}: {
  name: string
  path: string
  depth: number
  expanded: boolean
  onPress: () => void
}) {
  const Chevron = expanded ? ChevronDown : ChevronRight
  const FolderIcon = expanded ? FolderOpen : Folder

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={path}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={{ paddingLeft: 12 + Math.min(depth, 8) * 14 }}
      className="min-h-10 flex-row items-center gap-2 border-b border-border bg-muted/30 pr-3 hover:bg-muted"
    >
      <Chevron size={15} color="#71717a" />
      <FolderIcon size={17} color="#71717a" />
      <MText numberOfLines={1} className="flex-1 text-sm font-medium">
        {name}
      </MText>
    </Pressable>
  )
}
