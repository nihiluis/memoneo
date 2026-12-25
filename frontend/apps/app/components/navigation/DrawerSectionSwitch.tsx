import { useRouter } from "expo-router"
import { useAtomValue } from "jotai"
import { ListChecks, NotebookText } from "lucide-react-native"
import { useEffect, useState } from "react"
import { Platform, Pressable, View } from "react-native"
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated"

import { MText } from "@/components/reusables/MText"
import { useI18n, type TranslationKey } from "@/lib/i18n"
import { selectedNoteIdAtom } from "@/lib/notes/state"

import { useAppDrawer } from "./appDrawerContext"

const sections = [
  { id: "notes", titleKey: "drawer.notes" as TranslationKey, Icon: NotebookText },
  { id: "planner", titleKey: "drawer.planner" as TranslationKey, Icon: ListChecks },
] as const

export type DrawerSection = (typeof sections)[number]["id"]

export function DrawerSectionSwitch({ section }: { section: DrawerSection }) {
  const { t } = useI18n()
  const router = useRouter()
  const { closeDrawer } = useAppDrawer()
  const selectedNoteId = useAtomValue(selectedNoteIdAtom)

  const position = sections.findIndex(({ id }) => id === section)
  const [tabWidth, setTabWidth] = useState(0)
  const thumb = useSharedValue(position)
  useEffect(() => {
    thumb.set(withSpring(position, { mass: 1, stiffness: 380, damping: 26 }))
  }, [position, thumb])
  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: thumb.get() * tabWidth }] }))

  function openSection(next: DrawerSection) {
    closeDrawer()
    if (next === "planner") {
      if (section !== "planner") router.navigate("/planner")
      return
    }
    // On web the URL owns the note selection, so carry it back to the notes screen.
    router.navigate(
      Platform.OS === "web" && selectedNoteId
        ? { pathname: "/", params: { note: selectedNoteId } }
        : "/"
    )
  }

  return (
    <View accessibilityRole="tablist" className="mb-3 flex-row rounded-[13px] bg-zinc-500/15 p-[3px]">
      <Animated.View
        className="absolute bottom-[3px] left-[3px] top-[3px] rounded-[10px] bg-background shadow-sm"
        pointerEvents="none"
        style={[{ width: tabWidth }, thumbStyle]}
      />
      {sections.map(({ id, titleKey, Icon }) => {
        const title = t(titleKey)
        const selected = section === id
        return (
          <Pressable
            key={id}
            accessibilityLabel={title}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            aria-selected={selected}
            className="min-h-9 flex-1 flex-row items-center justify-center gap-2 rounded-[10px] web:cursor-pointer"
            onLayout={event => setTabWidth(event.nativeEvent.layout.width)}
            onPress={() => openSection(id)}
          >
            <Icon size={18} color="#a1a1aa" />
            <MText className={selected ? "text-sm font-semibold" : "text-sm font-semibold text-muted-foreground"}>
              {title}
            </MText>
          </Pressable>
        )
      })}
    </View>
  )
}
