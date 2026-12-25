import { useAtomValue } from "jotai"
import { View } from "react-native"

import { dragItemAtom } from "@/components/drag/dragState"
import { useDropArea } from "@/components/drag/useDropArea"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { toGoalTargetId } from "@/lib/planner/goalTree"
import { usePalette } from "@/lib/theme/usePalette"

/** Appears below the goals while one from a folder is held, to take it out of there. */
export function NoGoalFolderDropArea() {
  const { t } = useI18n()
  const item = useAtomValue(dragItemAtom)
  const { ref, isHovered } = useDropArea(toGoalTargetId({ folderId: "" }), "goal")
  const { green } = usePalette()
  if (item?.kind !== "goal" || !item.goal.folderId) return null
  return (
    <View
      ref={ref}
      className="mt-2 h-11 items-center justify-center rounded-[15px] border-2 border-dashed border-muted-foreground/40"
      style={isHovered ? { backgroundColor: green.tint, borderColor: green.solid } : undefined}
    >
      <MText className="text-sm text-muted-foreground" style={isHovered ? { color: green.text } : undefined}>
        {t("drawer.noFolder")}
      </MText>
    </View>
  )
}
