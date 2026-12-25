import { type CSSProperties, useEffect } from "react"
import type { Note } from "@memoneo/shared"
import { FileText, Folder, Menu } from "lucide-react-native"
import { Platform, Pressable, TextInput, useWindowDimensions, View } from "react-native"

import { useAppDrawer } from "@/components/navigation/AppDrawer"
import { MText } from "@/components/reusables/MText"
import { ChunkButton } from "@/components/ui/ChunkButton"
import { useI18n } from "@/lib/i18n"
import type { PaletteName } from "@/lib/theme/palette"
import { usePalette } from "@/lib/theme/usePalette"

import { EDITOR_GUTTER } from "./editorGutter"

type NoteHeaderProps = {
  color: PaletteName
  /** Path of the note's folder, empty when it is in none. */
  folder: string
  note: Note | null
  title: string
  onChangeTitle: (title: string) => void
  onSave: () => void
  hasUnsavedChanges: boolean
  saveDisabled?: boolean
}

export function NoteHeader({
  color,
  folder,
  note,
  title,
  onChangeTitle,
  onSave,
  hasUnsavedChanges,
  saveDisabled = false,
}: NoteHeaderProps) {
  const { t } = useI18n()
  const canSave = hasUnsavedChanges && !saveDisabled
  useEffect(() => {
    if (Platform.OS !== "web") return
    const save = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault()
        if (canSave) onSave()
      }
    }
    window.addEventListener("keydown", save)
    return () => window.removeEventListener("keydown", save)
  }, [canSave, onSave])
  const { openDrawer } = useAppDrawer()
  const { width } = useWindowDimensions()
  const { solid, tint, text } = usePalette()[color]
  const isWide = Platform.OS === "web" && width >= 760

  const titleInput = (
    <TextInput
      accessibilityLabel={t("editor.noteTitle")}
      autoComplete="off"
      autoCorrect={false}
      className={`min-w-0 p-0 text-foreground web:outline-none ${
        isWide ? "text-[38px] font-extrabold leading-[46px] tracking-tight" : "flex-1 text-2xl font-bold"
      }`}
      style={{ flexShrink: 1 }}
      editable={!!note}
      onChangeText={onChangeTitle}
      placeholder={t("common.untitled")}
      placeholderTextColor="#8b8b97"
      cursorColor={solid}
      selectionColor={`${solid}55`}
      selectionHandleColor={solid}
      spellCheck={false}
      value={title}
    />
  )

  return (
    <View className="z-[2] bg-background">
      <View className="h-16 flex-row items-center gap-2 px-3.5">
        <Pressable
          accessibilityLabel={t("common.openNavigation")}
          accessibilityRole="button"
          className="h-10 w-10 items-center justify-center rounded-xl hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          onPress={openDrawer}
        >
          <Menu size={22} color="#8b8b97" />
        </Pressable>
        {isWide ? (
          <View className="min-w-0 flex-1 flex-row">
            {note && (
              <View className="max-w-full flex-row items-center gap-1.5 rounded-[9px] px-2.5 py-1.5" style={{ backgroundColor: tint }}>
                {folder ? <Folder size={15} color={text} /> : <FileText size={15} color={text} />}
                <MText className="shrink text-sm font-semibold" numberOfLines={1} style={{ color: text }}>
                  {folder ? folder.split("/").join(" / ") : t("drawer.noFolder")}
                </MText>
              </View>
            )}
          </View>
        ) : (
          titleInput
        )}
        {note && (
          <View accessibilityLiveRegion="polite">
            {hasUnsavedChanges ? (
              <ChunkButton
                accessibilityLabel={t("editor.saveNote")}
                className="h-[38px] px-4"
                color={color}
                disabled={saveDisabled}
                hitSlop={8}
                onPress={onSave}
              >
                <MText className="text-sm font-bold text-white">{t("common.save")}</MText>
              </ChunkButton>
            ) : (
              <View className="h-[38px] justify-center rounded-[13px] bg-zinc-500/10 px-3.5">
                <MText className="text-sm font-semibold text-muted-foreground">{t("editor.saved")}</MText>
              </View>
            )}
          </View>
        )}
      </View>
      {isWide && note && (
        // The body's textarea uses the same CSS padding, which React Native styles cannot express.
        <div style={{ boxSizing: "border-box", display: "flex", flexDirection: "column", padding: `14px ${EDITOR_GUTTER} 6px` } as CSSProperties}>
          {titleInput}
        </div>
      )}
    </View>
  )
}
