import type { Note } from "@memoneo/shared"
import { ChevronDown, ChevronRight, Ellipsis, Folder } from "lucide-react-native"
import { memo } from "react"
import { Platform, Pressable, View } from "react-native"
import { GestureDetector } from "react-native-gesture-handler"

import { folderTarget } from "@/components/drag/dragState"
import { LandingBounce } from "@/components/drag/LandingBounce"
import { useDropArea } from "@/components/drag/useDropArea"
import { usePickUp } from "@/components/drag/usePickUp"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/reusables/utils"
import { getFolderColor } from "@/lib/theme/palette"
import { usePalette } from "@/lib/theme/usePalette"

import { getNoteTitle, getRowFolderId, type TreeRow } from "./noteTree"
import { useHeldNoteId } from "./useHeldNoteId"
import { useNoteDrop } from "./useNoteDrop"

type NoteTreeRowProps = {
  expanded: boolean
  /** Rows of a card are separate list items, so each draws its part of the card. */
  firstInCard: boolean
  lastInCard: boolean
  item: TreeRow
  onOpenNoteOptions: (note: Note) => void
  onSelectFolder: (folderId: string) => void
  onSelectNote: (noteId: string) => void
  onToggleFolder: (folderId: string) => void
  selectedFolderId: string
  selectedNoteId: string
}

function NoteTreeRowComponent({ firstInCard, lastInCard, ...props }: NoteTreeRowProps) {
  const { item } = props
  const folderId = getRowFolderId(item)
  const color = usePalette()[getFolderColor(folderId)]
  const { ref, isHovered, landedAt } = useDropArea(folderTarget(folderId), "note")

  return (
    <View
      ref={ref}
      className={cn(
        "bg-background px-1",
        firstInCard && "rounded-t-[15px] pt-1",
        lastInCard && "mb-2 rounded-b-[15px] pb-1"
      )}
      style={isHovered ? { backgroundColor: color.tint } : undefined}
    >
      {item.kind === "folder" ? (
        <FolderRow {...props} item={item} landedAt={landedAt} />
      ) : (
        <NoteRow {...props} item={item} />
      )}
    </View>
  )
}

type RowProps<Kind extends TreeRow["kind"]> = Omit<NoteTreeRowProps, "firstInCard" | "lastInCard" | "item"> & {
  item: Extract<TreeRow, { kind: Kind }>
}

function FolderRow({
  expanded,
  item: { folder, depth },
  landedAt,
  onSelectFolder,
  onToggleFolder,
  selectedFolderId,
}: RowProps<"folder"> & { landedAt: number }) {
  const { t } = useI18n()
  const color = usePalette()[getFolderColor(folder.id)]
  const Chevron = expanded ? ChevronDown : ChevronRight
  const selected = folder.id === selectedFolderId

  return (
    <View className="min-h-10 flex-row items-center" style={{ paddingLeft: getTreePadding(depth) }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => onSelectFolder(folder.id)}
        className="min-h-10 flex-1 flex-row items-center gap-2.5 rounded-[11px] px-2.5 hover:bg-zinc-500/10 focus:bg-zinc-500/10 active:bg-zinc-500/20 web:cursor-pointer"
      >
        <LandingBounce landedAt={landedAt}>
          <Folder size={18} color={color.solid} fill={selected ? color.solid : color.tint} />
        </LandingBounce>
        <MText numberOfLines={1} className="flex-1 text-[15px] font-bold">
          {folder.name}
        </MText>
        <MText className="text-[13px] text-muted-foreground">{folder.notes.length}</MText>
      </Pressable>
      <Pressable
        accessibilityLabel={expanded ? t("drawer.collapseFolder") : t("drawer.expandFolder")}
        accessibilityRole="button"
        className="h-9 w-9 items-center justify-center rounded-[11px] hover:bg-zinc-500/10 focus:bg-zinc-500/10 active:bg-zinc-500/20 web:cursor-pointer"
        onPress={() => onToggleFolder(folder.id)}
      >
        <Chevron size={16} color="#8b8b97" />
      </Pressable>
    </View>
  )
}

function NoteRow({ item: { note, depth }, onOpenNoteOptions, onSelectNote, selectedNoteId }: RowProps<"note">) {
  const { t } = useI18n()
  const colorName = getFolderColor(note.file?.path ?? "")
  const color = usePalette()[colorName]
  const selected = note.id === selectedNoteId
  const isHeld = useHeldNoteId() === note.id
  const title = getNoteTitle(note)
  const dropNote = useNoteDrop()
  const { gesture, onLayout, wasDragged } = usePickUp({
    describe: () => ({
      item: { kind: "note", note, label: title || t("common.untitled"), color: colorName },
      onDrop: targetId => dropNote(targetId, note),
    }),
    onHold: () => onOpenNoteOptions(note),
  })

  return (
    <GestureDetector gesture={gesture} touchAction="pan-y">
      <View
        className={cn(
          "min-h-10 flex-row items-center rounded-[11px] pr-1",
          !selected && !isHeld && "web:hover:bg-zinc-500/10 web:focus-within:bg-zinc-500/10 web:active:bg-zinc-500/20"
        )}
        onLayout={onLayout}
        style={{ paddingLeft: getTreePadding(depth - 1), backgroundColor: selected && !isHeld ? color.tint : undefined }}
      >
        {isHeld && (
          <View
            className="absolute inset-0 rounded-[11px] border-2 border-dashed border-muted-foreground/40"
            pointerEvents="none"
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityState={{ selected }}
          onPress={() => {
            if (!wasDragged()) onSelectNote(note.id)
          }}
          // Only hidden while held, as removing the pressed element would end the gesture.
          className={cn("min-h-10 flex-1 flex-row items-center rounded-[11px] pl-[17px] web:cursor-grab", isHeld && "opacity-0")}
        >
          <View
            className="mr-[17px] h-[18px] w-1 rounded-full"
            style={{ backgroundColor: color.solid, opacity: selected ? 1 : 0.35 }}
          />
          <MText
            numberOfLines={1}
            className={cn("flex-1 text-[15px] web:select-none", selected && "font-bold")}
            style={selected ? { color: color.text } : undefined}
          >
            {title}
          </MText>
        </Pressable>
        {Platform.OS === "web" && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("drawer.optionsFor", { title })}
            className={cn(
              "h-8 w-8 items-center justify-center rounded-[9px] hover:bg-zinc-500/20 focus:bg-zinc-500/20 active:bg-zinc-500/40 web:cursor-pointer",
              isHeld && "opacity-0"
            )}
            onPress={() => onOpenNoteOptions(note)}
          >
            <Ellipsis size={18} color="#8b8b97" />
          </Pressable>
        )}
      </View>
    </GestureDetector>
  )
}

function getTreePadding(depth: number) {
  return Math.min(Math.max(depth, 0), 8) * 16
}

export const NoteTreeRow = memo(
  NoteTreeRowComponent,
  (prevProps, nextProps) => {
    if (prevProps.item.kind !== nextProps.item.kind) {
      return false
    }

    if (
      prevProps.expanded !== nextProps.expanded ||
      prevProps.firstInCard !== nextProps.firstInCard ||
      prevProps.lastInCard !== nextProps.lastInCard ||
      prevProps.item.id !== nextProps.item.id ||
      prevProps.item.depth !== nextProps.item.depth ||
      prevProps.selectedFolderId !== nextProps.selectedFolderId ||
      prevProps.selectedNoteId !== nextProps.selectedNoteId ||
      prevProps.onOpenNoteOptions !== nextProps.onOpenNoteOptions ||
      prevProps.onSelectFolder !== nextProps.onSelectFolder ||
      prevProps.onSelectNote !== nextProps.onSelectNote ||
      prevProps.onToggleFolder !== nextProps.onToggleFolder
    ) {
      return false
    }

    if (prevProps.item.kind === "folder" && nextProps.item.kind === "folder") {
      return (
        prevProps.item.folder.id === nextProps.item.folder.id &&
        prevProps.item.folder.name === nextProps.item.folder.name &&
        prevProps.item.folder.notes.length === nextProps.item.folder.notes.length
      )
    }

    if (prevProps.item.kind === "note" && nextProps.item.kind === "note") {
      return (
        prevProps.item.note.id === nextProps.item.note.id &&
        prevProps.item.note.title === nextProps.item.note.title &&
        prevProps.item.note.file?.title === nextProps.item.note.file?.title &&
        prevProps.item.note.file?.path === nextProps.item.note.file?.path
      )
    }

    return false
  }
)
