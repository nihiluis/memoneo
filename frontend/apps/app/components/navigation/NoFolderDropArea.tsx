import { useAtomValue } from "jotai"
import { View } from "react-native"

import { dragItemAtom, folderTarget } from "@/components/drag/dragState"
import { useDropArea } from "@/components/drag/useDropArea"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { getNoteParentFolderId } from "@/lib/notes/state"
import { usePalette } from "@/lib/theme/usePalette"

/** Appears below the notes while a note from a folder is held, to take it out of there. */
export function NoFolderDropArea() {
  const { t } = useI18n()
  const item = useAtomValue(dragItemAtom)
  const { ref, isHovered } = useDropArea(folderTarget(""), "note")
  const { green } = usePalette()
  if (item?.kind !== "note" || !getNoteParentFolderId(item.note)) return null
  return (
    <View
      ref={ref}
      className="h-11 items-center justify-center rounded-[15px] border-2 border-dashed border-muted-foreground/40"
      style={isHovered ? { backgroundColor: green.tint, borderColor: green.solid } : undefined}
    >
      <MText className="text-sm text-muted-foreground" style={isHovered ? { color: green.text } : undefined}>
        {t("drawer.noFolder")}
      </MText>
    </View>
  )
}
