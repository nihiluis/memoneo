import {
  ChevronDown, ChevronRight, Eye, EyeOff, Folder, FolderPlus, Pencil, Plus, Trash2,
} from "lucide-react-native"
import { Pressable, View } from "react-native"

import { LandingBounce } from "@/components/drag/LandingBounce"
import { useDropArea } from "@/components/drag/useDropArea"
import { MText } from "@/components/reusables/MText"
import { Alert } from "@/lib/alert"
import { toGoalTargetId, type GoalTreeRow } from "@/lib/planner/goalTree"
import type { PlannerChange } from "@/lib/planner/storage"
import { cn } from "@/lib/reusables/utils"
import { getFolderColor } from "@/lib/theme/palette"
import { usePalette } from "@/lib/theme/usePalette"

import { OptionsMenu } from "./OptionsMenu"

type GoalFolderRowProps = {
  row: Extract<GoalTreeRow, { kind: "folder" }>
  expanded: boolean
  disabled: boolean
  onToggle: () => void
  onRename: () => void
  onAdd: (kind: "goal" | "folder") => void
  onChange: (change: PlannerChange) => void
}

export function GoalFolderRow({ row, expanded, disabled, onToggle, onRename, onAdd, onChange }: GoalFolderRowProps) {
  const { folder, topFolder, count, hidden } = row
  const color = usePalette()[getFolderColor(topFolder.title)]
  const { ref, isHovered, landedAt } = useDropArea(toGoalTargetId({ folderId: folder.id }), "goal")
  const Chevron = expanded ? ChevronDown : ChevronRight

  function confirmDelete() {
    Alert.alert(`Delete “${folder.title}”?`, "Its goals and folders are kept and move up one level.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => onChange({ action: "delete", item: folder }) },
    ])
  }

  return (
    <View
      ref={ref}
      className={cn("border-b border-border py-1", hidden && "opacity-50")}
    >
      {/* Rounded on its own, as rounding the row would bend its border. */}
      <View
        className="flex-row items-center rounded-md"
        style={isHovered ? { backgroundColor: color.tint } : undefined}
      >
        <Pressable
          accessibilityLabel={`${folder.title}, ${count} open`}
          accessibilityRole="button"
          aria-expanded={expanded}
          className="min-h-10 flex-1 flex-row items-center gap-1 rounded-md hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          onPress={onToggle}
        >
          <View className="w-10 items-center"><Chevron size={18} color="#a1a1aa" /></View>
          <View className="flex-1 flex-row items-center gap-2.5 px-2">
            <LandingBounce landedAt={landedAt}>
              <Folder size={18} color={color.solid} fill={color.tint} />
            </LandingBounce>
            <MText className="shrink font-semibold" numberOfLines={1}>{folder.title}</MText>
            <MText className="text-sm text-muted-foreground">{count}</MText>
          </View>
        </Pressable>
        <OptionsMenu
          label={`Options for folder ${folder.title}`}
          disabled={disabled}
          options={[
            { label: "Add goal", icon: Plus, onPress: () => onAdd("goal") },
            { label: "Add folder", icon: FolderPlus, onPress: () => onAdd("folder") },
            { label: "Rename", icon: Pencil, onPress: onRename },
            folder.hidden
              ? { label: "Unhide", icon: Eye, onPress: () => onChange({ action: "unhide", item: folder }) }
              : { label: "Hide", icon: EyeOff, onPress: () => onChange({ action: "hide", item: folder }) },
            { label: "Delete", icon: Trash2, destructive: true, onPress: confirmDelete },
          ]}
        />
      </View>
    </View>
  )
}
