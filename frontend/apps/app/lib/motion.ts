import AsyncStorage from "@react-native-async-storage/async-storage"
import { atom, useAtomValue } from "jotai"
import { useReducedMotion } from "react-native-reanimated"

const ALWAYS_ANIMATE_KEY = "settings.alwaysAnimate"

const storedAlwaysAnimateAtom = atom(false)
storedAlwaysAnimateAtom.onMount = set => {
  void AsyncStorage.getItem(ALWAYS_ANIMATE_KEY).then(value => set(value === "true"))
}

/** Whether to animate even though the system asks for reduced motion. */
export const alwaysAnimateAtom = atom(
  get => get(storedAlwaysAnimateAtom),
  (_get, set, value: boolean) => {
    set(storedAlwaysAnimateAtom, value)
    void AsyncStorage.setItem(ALWAYS_ANIMATE_KEY, String(value))
  }
)

/** True when movement should be skipped. */
export function useCalmMotion() {
  const alwaysAnimate = useAtomValue(alwaysAnimateAtom)
  return useReducedMotion() && !alwaysAnimate
}
