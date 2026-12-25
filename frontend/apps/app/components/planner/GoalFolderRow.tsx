import {
  ChevronDown, ChevronRight, Eye, EyeOff, Folder, FolderPlus, Pencil, Plus, Trash2,
} from "lucide-react-native"
import { Pressable, View } from "react-native"

import { LandingBounce } from "@/components/drag/LandingBounce"
import { useDropArea } from "@/components/drag/useDropArea"
import { MText } from "@/components/reusables/MText"
import { Alert } from "@/lib/alert"
import { useI18n } from "@/lib/i18n"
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
  const { t } = useI18n()
  const { folder, topFolder, count, hidden } = row
  const color = usePalette()[getFolderColor(topFolder.title)]
  const { ref, isHovered, landedAt } = useDropArea(toGoalTargetId({ folderId: folder.id }), "goal")
  const Chevron = expanded ? ChevronDown : ChevronRight

  function confirmDelete() {
    Alert.alert(t("planner.deleteFolderTitle", { title: folder.title }), t("planner.deleteFolderMessage"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.delete"), style: "destructive", onPress: () => onChange({ action: "delete", item: folder }) },
    ])
  }

  return (
    <View
      ref={ref}
      className={cn("flex-row items-center border-b border-border py-1", hidden && "opacity-50")}
      style={isHovered ? { backgroundColor: color.tint } : undefined}
    >
      <Pressable
        accessibilityLabel={t("planner.folderOpenCount", { title: folder.title, count })}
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
        label={t("planner.optionsForFolder", { title: folder.title })}
        disabled={disabled}
        options={[
          { label: t("planner.addGoal"), icon: Plus, onPress: () => onAdd("goal") },
          { label: t("planner.addFolder"), icon: FolderPlus, onPress: () => onAdd("folder") },
          { label: t("common.rename"), icon: Pencil, onPress: onRename },
          folder.hidden
            ? { label: t("common.unhide"), icon: Eye, onPress: () => onChange({ action: "unhide", item: folder }) }
            : { label: t("common.hide"), icon: EyeOff, onPress: () => onChange({ action: "hide", item: folder }) },
          { label: t("common.delete"), icon: Trash2, destructive: true, onPress: confirmDelete },
        ]}
      />
    </View>
  )
}
