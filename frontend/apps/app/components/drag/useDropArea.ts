import { useAtomValue } from "jotai"
import { type ComponentRef, useEffect, useRef } from "react"
import type { View } from "react-native"

import {
  dragItemAtom,
  hoveredTargetAtom,
  landedTargetAtom,
  registerDropArea,
  type DragItem,
} from "./dragState"

/** Makes the view that gets `ref` a place where held items can be dropped. */
export function useDropArea(id: string, accepts: DragItem["kind"]) {
  const ref = useRef<ComponentRef<typeof View>>(null)
  const isOpen = useAtomValue(dragItemAtom)?.kind === accepts
  const isHovered = useAtomValue(hoveredTargetAtom) === id
  const landed = useAtomValue(landedTargetAtom)

  useEffect(
    () =>
      registerDropArea({
        id,
        accepts,
        measure: () =>
          new Promise(resolve => {
            if (!ref.current) return resolve(null)
            ref.current.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }))
          }),
      }),
    [accepts, id]
  )

  return { ref, isOpen, isHovered: isOpen && isHovered, landedAt: landed?.id === id ? landed.at : 0 }
}
