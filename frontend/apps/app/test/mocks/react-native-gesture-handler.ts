import type React from "react"

export type MockGesture = {
  handlers: Record<string, (...args: unknown[]) => void>
  config: Record<string, unknown>
}

/** Records what a gesture is set up with, so that tests can run its handlers. */
function createGesture() {
  const gesture: MockGesture = { handlers: {}, config: {} }
  const builder: unknown = new Proxy(gesture, {
    get(target, name: string) {
      if (name in target) return target[name as keyof MockGesture]
      return (value: unknown) => {
        if (typeof value === "function") target.handlers[name] = value as () => void
        else target.config[name] = value
        return builder
      }
    },
  })
  return builder
}

export const Gesture = { Pan: createGesture }
export const GestureDetector = ({ children }: { children: React.ReactNode }) => children
