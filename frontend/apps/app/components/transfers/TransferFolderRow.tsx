import { useMemo } from "react"
import { ChevronDown, ChevronRight, Folder, FolderOpen } from "lucide-react-native"
import { Pressable, View } from "react-native"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import type { PathTreeNode } from "@/lib/notes/pathTree"
import type { TransferNote } from "@/lib/notes/transfer"
import {
  getFolderNoteIds,
  getTransferSelectionState,
} from "@/lib/notes/transferSelection"
import { TransferCheckbox } from "./TransferCheckbox"

export function TransferFolderRow({
  folder,
  depth,
  expanded,
  selected,
  disabled,
  searching,
  onToggleFolder,
  onToggleSelection,
}: {
  folder: PathTreeNode<TransferNote>
  depth: number
  expanded: boolean
  selected: ReadonlySet<string>
  disabled: boolean
  searching: boolean
  onToggleFolder: () => void
  onToggleSelection: (ids: readonly string[]) => void
}) {
  const { t } = useI18n()
  const Chevron = expanded ? ChevronDown : ChevronRight
  const FolderIcon = expanded ? FolderOpen : Folder
  const ids = useMemo(() => getFolderNoteIds(folder), [folder])

  return (
    <View
      style={{ paddingLeft: 4 + Math.min(depth, 8) * 14 }}
      className="min-h-10 flex-row items-center border-b border-border bg-muted/30"
    >
      <TransferCheckbox
        label={
          searching
            ? t("transfer.selectFolderMatching", { folder: folder.id })
            : t("transfer.selectFolderAll", { folder: folder.id })
        }
        checked={getTransferSelectionState(selected, ids)}
        disabled={disabled}
        onPress={() => onToggleSelection(ids)}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={folder.id}
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        onPress={onToggleFolder}
        className="min-h-10 min-w-0 flex-1 flex-row items-center gap-2 rounded-md px-2 hover:bg-muted"
      >
        <Chevron size={15} color="#71717a" />
        <FolderIcon size={17} color="#71717a" />
        <MText numberOfLines={1} className="flex-1 text-sm font-medium">
          {folder.name}
        </MText>
      </Pressable>
    </View>
  )
}
