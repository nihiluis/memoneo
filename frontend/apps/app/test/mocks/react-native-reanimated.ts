import { Text, View } from "./react-native"

const shared = <T,>(value: T) => {
  const sharedValue = {
    value,
    get: () => sharedValue.value,
    set: (next: T) => {
      sharedValue.value = next
    },
  }
  return sharedValue
}
const settled = <T,>(value: T) => value
const chain: Record<string, unknown> = new Proxy({}, { get: (_target, name) => (name === "then" ? undefined : () => chain) })

export default { View, Text }
export const useSharedValue = shared
export const useAnimatedStyle = (style: () => object) => style()
export const useReducedMotion = () => false
export const useFrameCallback = () => ({ setActive() {}, isActive: false })
export const withTiming = settled
export const withSpring = settled
export const withRepeat = settled
export const withSequence = <T,>(...values: T[]) => values.at(-1)
export const Easing = { steps: () => settled, in: settled, out: settled, quad: settled }
export const ReduceMotion = { System: "system", Never: "never" }
export const ReducedMotionConfig = () => null
export const FadeInDown = chain
export const FadeOutDown = chain
export const ZoomIn = chain
