import { useAtomValue } from "jotai"
import { GripVertical } from "lucide-react-native"
import type { ComponentProps } from "react"
import { View } from "react-native"
import { GestureDetector } from "react-native-gesture-handler"

import { dragItemAtom } from "@/components/drag/dragState"
import { useDropArea } from "@/components/drag/useDropArea"
import { usePickUp } from "@/components/drag/usePickUp"
import { toGoalTargetId, type GoalSide } from "@/lib/planner/goalTree"
import type { Goal } from "@/lib/planner/items"
import { cn } from "@/lib/reusables/utils"

import { PlannerRow } from "./PlannerRow"

type GoalRowProps = ComponentProps<typeof PlannerRow> & {
  item: Goal
  onDrop: (targetId: string) => Promise<void>
}

/** An open goal, which can be dragged to another place or into a folder. */
export function GoalRow({ item, onDrop, onEdit, onChange, ...props }: GoalRowProps) {
  const held = useAtomValue(dragItemAtom)
  const isHeld = held?.kind === "goal" && held.goal.id === item.id
  const { gesture, onLayout, wasDragged } = usePickUp({
    describe: () =>
      props.disabled ? null : { item: { kind: "goal", goal: item, label: item.title, color: "blue" }, onDrop },
  })

  return (
    <GestureDetector gesture={gesture} touchAction="pan-y">
      <View
        // Reaches into the page margin, as gestures only start inside the row.
        className={cn("group -ml-4 pl-4", isHeld && "opacity-40")}
        onLayout={onLayout}
      >
        <View
          // Fingers hold the goal itself, as they cannot hover to find the handle.
          className="absolute left-0 top-1 hidden h-10 w-4 items-center justify-center opacity-0 group-hover:opacity-100 web:flex web:cursor-grab"
          testID={`Handle of ${item.title}`}
        >
          <GripVertical size={16} color="#8b8b97" />
        </View>
        <PlannerRow
          {...props}
          item={item}
          onEdit={() => {
            if (!wasDragged()) onEdit()
          }}
          onChange={(change, options) => {
            if (!wasDragged()) onChange(change, options)
          }}
        />
        <DropEdge goalId={item.id} side="before" isOwn={isHeld} />
        <DropEdge goalId={item.id} side="after" isOwn={isHeld} />
      </View>
    </GestureDetector>
  )
}

/** Half of a row, with a line where the held goal would go. */
function DropEdge({ goalId, side, isOwn }: { goalId: string; side: GoalSide; isOwn: boolean }) {
  const { ref, isHovered } = useDropArea(toGoalTargetId({ side, goalId }), "goal")
  return (
    <View
      ref={ref}
      className={cn("absolute left-4 right-0 h-1/2", side === "before" ? "top-0" : "bottom-0")}
      collapsable={false}
      pointerEvents="none"
    >
      {isHovered && !isOwn && (
        <View className={cn("absolute inset-x-0 h-0.5 rounded-full bg-blue-500", side === "before" ? "-top-px" : "-bottom-px")} />
      )}
    </View>
  )
}
