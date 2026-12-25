import { Stack } from "expo-router"

import { AppDrawer } from "@/components/navigation/AppDrawer"
import { SyncProvider } from "@/components/sync/SyncProvider"

export default function AppLayout() {
  return (
    <SyncProvider>
      <AppDrawer>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="records" />
          <Stack.Screen name="planner" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="backend-settings" />
        </Stack>
      </AppDrawer>
    </SyncProvider>
  )
}
