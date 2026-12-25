import { useRouter } from "expo-router"
import { Platform } from "react-native"

import type { PlannerView } from "./view"

/** Switches planner view through the route; call only while the planner is focused. */
export function useOpenPlannerView(currentView: PlannerView) {
  const router = useRouter()

  return (view: PlannerView) => {
    if (view === currentView) return
    // setParams replaces the browser history entry, so push on web to keep Back working.
    if (Platform.OS === "web") router.push({ pathname: "/planner", params: { view } })
    else router.setParams({ view })
  }
}
