import { createContext, useContext } from "react"

export type AppDrawerContextValue = {
  closeDrawer: () => void
  drawerOpen: boolean
  openDrawer: () => void
  /** True while the drawer is pinned beside the content (wide web). */
  permanent: boolean
}

export const AppDrawerContext = createContext<AppDrawerContextValue | null>(null)

export function useAppDrawer() {
  const context = useContext(AppDrawerContext)
  if (!context) {
    throw new Error("useAppDrawer must be used inside AppDrawer")
  }
  return context
}
