import { useRouter } from "expo-router"
import { useAtomValue } from "jotai"
import { ListChecks, NotebookText } from "lucide-react-native"
import { Platform, Pressable, View } from "react-native"

import { MText } from "@/components/reusables/MText"
import { selectedNoteIdAtom } from "@/lib/notes/state"

import { useAppDrawer } from "./appDrawerContext"

const sections = [
  { id: "notes", title: "Notes", Icon: NotebookText },
  { id: "planner", title: "Planner", Icon: ListChecks },
] as const

export type DrawerSection = (typeof sections)[number]["id"]

export function DrawerSectionSwitch({ section }: { section: DrawerSection }) {
  const router = useRouter()
  const { closeDrawer } = useAppDrawer()
  const selectedNoteId = useAtomValue(selectedNoteIdAtom)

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
    <View accessibilityRole="tablist" className="mb-3 flex-row gap-1 rounded-lg bg-muted p-1">
      {sections.map(({ id, title, Icon }) => {
        const selected = section === id
        return (
          <Pressable
            key={id}
            accessibilityLabel={title}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            aria-selected={selected}
            className={`min-h-10 flex-1 flex-row items-center justify-center gap-2 rounded-md web:cursor-pointer ${selected ? "bg-background" : "hover:bg-accent focus:bg-accent active:bg-accent"}`}
            onPress={() => openSection(id)}
          >
            <Icon size={18} color="#a1a1aa" />
            <MText className={selected ? "text-sm font-semibold" : "text-sm text-muted-foreground"}>
              {title}
            </MText>
          </Pressable>
        )
      })}
    </View>
  )
}
