import type { Note } from "@memoneo/shared"
import { useSegments } from "expo-router"
import { memo } from "react"
import { StyleSheet, View } from "react-native"
import { SyncStatus } from "@/components/sync/SyncStatus"
import { SafeAreaView } from "@/components/ui/SafeAreaView"
import { isFocusedRoutePlanner } from "@/lib/navigation/isPlanner"

import { SettingsDrawerAction } from "./actions/SettingsDrawerAction"
import { DrawerActions } from "./DrawerActions"
import { DrawerNoteTreeList } from "./DrawerNoteTreeList"
import { DrawerPlannerNav } from "./DrawerPlannerNav"
import { DrawerSectionSwitch } from "./DrawerSectionSwitch"
import { WebFileActions } from "./WebFileActions"

type DrawerContentProps = {
  onOpenNoteOptions: (note: Note) => void
}

function DrawerContentComponent({ onOpenNoteOptions }: DrawerContentProps) {
  const isPlanner = isFocusedRoutePlanner(useSegments())

  return (
    <SafeAreaView className="bg-sidebar" style={styles.flex}>
      <View className="px-3 pb-2 pt-3" style={styles.flex}>
        <DrawerSectionSwitch section={isPlanner ? "planner" : "notes"} />
        {isPlanner ? (
          <>
            <DrawerPlannerNav />
            <View className="mt-3 flex-row">
              <SettingsDrawerAction />
            </View>
          </>
        ) : (
          <>
            <DrawerNoteTreeList onOpenNoteOptions={onOpenNoteOptions} />
            <DrawerActions />
          </>
        )}
      </View>
      {!isPlanner && <WebFileActions />}
      <SyncStatus section={isPlanner ? "planner" : "notes"} />
    </SafeAreaView>
  )
}

export const DrawerContent = memo(DrawerContentComponent)

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
})
