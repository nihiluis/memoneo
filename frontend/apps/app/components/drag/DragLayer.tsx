import { useAtomValue, useStore } from "jotai"
import type React from "react"
import { useEffect, useMemo, useState } from "react"
import { Platform, StyleSheet, View } from "react-native"
import {
  ReducedMotionConfig,
  ReduceMotion,
  useFrameCallback,
  useSharedValue,
} from "react-native-reanimated"

import { ToastHost } from "@/components/ui/Toast"
import { alwaysAnimateAtom, useCalmMotion } from "@/lib/motion"

import { DragContext } from "./dragContext"
import { createDragController, type HeldDrag } from "./dragController"
import { dragItemAtom } from "./dragState"
import { HeldBlock } from "./HeldBlock"

const REST_TILT = 4

/** Draws the held item above the whole app and finds what it is dropped on. */
export function DragLayer({ children }: { children: React.ReactNode }) {
  const store = useStore()
  const calm = useCalmMotion()
  const alwaysAnimate = useAtomValue(alwaysAnimateAtom)
  const isCalm = useSharedValue(calm)
  useEffect(() => {
    isCalm.set(calm)
  }, [calm, isCalm])

  const [held, setHeld] = useState<HeldDrag | null>(null)
  const motion = useBlockMotion()
  const targetX = useSharedValue(0)
  const targetY = useSharedValue(0)
  const { x, y, tilt } = motion

  // Follows the pointer a little behind and leans into the movement.
  const follow = useFrameCallback(frame => {
    // Two frames can have the same time, and dividing by that would break the tilt.
    const frames = Math.min(Math.max((frame.timeSincePreviousFrame ?? 16) / 16.7, 0.25), 3)
    const catchUp = calm ? 1 : 1 - Math.pow(0.7, frames)
    const previousX = x.get()
    x.set(x.get() + (targetX.get() - x.get()) * catchUp)
    y.set(y.get() + (targetY.get() - y.get()) * catchUp)
    const speed = (x.get() - previousX) / frames
    const lean = calm ? 0 : Math.max(-17, Math.min(17, speed * 1.1)) + REST_TILT
    tilt.set(tilt.get() + (lean - tilt.get()) * (1 - Math.pow(0.84, frames)))
  }, false)

  const controller = useMemo(
    () =>
      createDragController({
        store,
        motion,
        targetX,
        targetY,
        setFollowing: follow.setActive,
        setHeld,
        isCalm: () => isCalm.get(),
      }),
    [follow, isCalm, motion, store, targetX, targetY]
  )

  useEffect(() => {
    if (Platform.OS !== "web") return
    // Lists scroll when a finger moves right away, but not once it holds something.
    // Listening only from then on is too late for the browser.
    const keepFromScrolling = (event: TouchEvent) => {
      if (store.get(dragItemAtom) && event.cancelable) event.preventDefault()
    }
    document.addEventListener("touchmove", keepFromScrolling, { passive: false })
    return () => document.removeEventListener("touchmove", keepFromScrolling)
  }, [store])

  useEffect(() => {
    if (Platform.OS !== "web" || !held) return
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") controller.cancel()
    }
    const { style } = document.body
    style.cursor = "grabbing"
    style.userSelect = "none"
    window.addEventListener("keydown", cancelOnEscape)
    return () => {
      style.cursor = ""
      style.userSelect = ""
      window.removeEventListener("keydown", cancelOnEscape)
    }
  }, [controller, held])

  return (
    <DragContext.Provider value={controller}>
      <ReducedMotionConfig mode={alwaysAnimate ? ReduceMotion.Never : ReduceMotion.System} />
      {children}
      <View pointerEvents="box-none" style={styles.layer}>
        <ToastHost />
        {held && <HeldBlock item={held.item} motion={motion} width={held.blockWidth} />}
      </View>
    </DragContext.Provider>
  )
}

function useBlockMotion() {
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const tilt = useSharedValue(0)
  const scale = useSharedValue(1)
  const opacity = useSharedValue(1)
  const crumple = useSharedValue(0)
  return useMemo(() => ({ x, y, tilt, scale, opacity, crumple }), [crumple, opacity, scale, tilt, x, y])
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 100 },
})
