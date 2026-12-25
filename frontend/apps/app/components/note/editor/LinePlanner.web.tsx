import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useAtomValue, useSetAtom } from "jotai"
import { GripVertical } from "lucide-react-native"
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react"
import { Pressable, View } from "react-native"
import { GestureDetector } from "react-native-gesture-handler"

import { dragItemAtom } from "@/components/drag/dragState"
import { usePickUp } from "@/components/drag/usePickUp"
import { toastAtom } from "@/components/ui/Toast"
import { Alert } from "@/lib/alert"
import { useI18n } from "@/lib/i18n"
import { getDropDays, getLineTodoTitle } from "@/lib/planner/lineTodo"
import { PLANNER_ITEMS_QUERY_KEY, PLANNER_SYNC_QUERY_KEY } from "@/lib/planner/query"
import { addPlannerItem, savePlannerChange } from "@/lib/planner/storage"
import { useToday } from "@/lib/planner/useToday"
import type { PaletteName } from "@/lib/theme/palette"

import { DaySlots } from "./DaySlots"
import { EDITOR_GUTTER } from "./editorGutter"
import { type LineLayout, measureLines } from "./lineLayout"

const HANDLE_SIZE = 28

type LinePlannerProps = {
  body: string
  color: PaletteName
  input: RefObject<HTMLTextAreaElement | null>
  /** The toolbar, which makes room for the days while a line is being planned. */
  children: ReactNode
}

/** Puts a handle beside the current line of a note, to drag that line onto a day in the planner. */
export function LinePlanner({ body, color, input, children }: LinePlannerProps) {
  const { t } = useI18n()
  const [line, setLine] = useState<LineLayout & { offset: number } | null>(null)
  const [choosing, setChoosing] = useState<string | null>(null)
  const isHolding = useAtomValue(dragItemAtom)?.kind === "line"
  const setToast = useSetAtom(toastAtom)
  const queryClient = useQueryClient()
  const today = useToday()
  const layout = useRef<{ key: string; lines: LineLayout[] } | null>(null)

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: PLANNER_SYNC_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: PLANNER_ITEMS_QUERY_KEY }),
    ])
  const plan = useMutation({
    networkMode: "always",
    scope: { id: "planner-items" },
    mutationFn: ({ title, day }: { title: string; day: string }) =>
      addPlannerItem({ type: "todo", title, dueDate: day }),
    onSuccess: (item, { day }) => {
      const dayTitle = getDropDays(today).find(option => option.day === day)?.inlineTitle
      setToast({
        message: t("editor.addedToPlannerToast", { day: dayTitle ?? day }),
        undo: async () => {
          await savePlannerChange({ action: "delete", item })
          await refresh()
        },
      })
      return refresh()
    },
    onError: error => Alert.alert(t("editor.addTodoFailedTitle"), String(error)),
  })

  const { gesture, onLayout, wasDragged } = usePickUp({
    describe: () => {
      const title = line && getLineTodoTitle(line.text)
      if (!title) return null
      return {
        item: { kind: "line", text: line.text, label: title, color },
        onDrop: async targetId => {
          await plan.mutateAsync({ title, day: targetId.slice("day:".length) }).catch(() => {})
        },
      }
    },
  })

  useEffect(() => {
    const field = input.current
    if (!field) return

    function getLines(field: HTMLTextAreaElement) {
      const key = `${field.clientWidth}\n${field.value}`
      if (layout.current?.key !== key) layout.current = { key, lines: measureLines(field) }
      return layout.current.lines
    }
    function show(found: LineLayout | undefined) {
      if (!field) return
      setLine(current => {
        if (!found || !getLineTodoTitle(found.text)) return null
        const offset = field.scrollTop
        return current?.top === found.top && current.offset === offset && current.text === found.text
          ? current
          : { ...found, offset }
      })
    }
    function showPointed(event: PointerEvent) {
      if (!field || event.buttons) return
      const y = event.clientY - field.getBoundingClientRect().top + field.scrollTop
      show(getLines(field).find(({ top, height }) => y >= top && y < top + height))
    }
    function showCurrent() {
      if (!field || document.activeElement !== field) return
      show(getLines(field)[field.value.slice(0, field.selectionStart).split("\n").length - 1])
    }
    const hide = () => setLine(null)
    field.addEventListener("pointermove", showPointed)
    field.addEventListener("keyup", showCurrent)
    field.addEventListener("click", showCurrent)
    field.addEventListener("scroll", hide)
    return () => {
      field.removeEventListener("pointermove", showPointed)
      field.removeEventListener("keyup", showCurrent)
      field.removeEventListener("click", showCurrent)
      field.removeEventListener("scroll", hide)
    }
  }, [input])

  // Typing moves lines, so the handle comes back with the next key or pointer move.
  const [shownBody, setShownBody] = useState(body)
  if (shownBody !== body) {
    setShownBody(body)
    setLine(null)
    setChoosing(null)
  }

  const isPlanning = isHolding || choosing !== null
  return (
    <>
      {line && (
        <div
          style={{
            position: "absolute",
            top: line.top - line.offset,
            left: `calc(${EDITOR_GUTTER} - ${HANDLE_SIZE + 8}px)`,
            touchAction: "none",
          }}
        >
          <GestureDetector gesture={gesture}>
            <View onLayout={onLayout}>
              <Pressable
                accessibilityLabel={t("editor.planThisLine")}
                accessibilityRole="button"
                className="items-center justify-center rounded-lg hover:bg-zinc-500/15 focus:bg-zinc-500/15 web:cursor-grab"
                onPress={() => {
                  if (!wasDragged()) setChoosing(current => (current ? null : getLineTodoTitle(line.text)))
                }}
                style={{ width: HANDLE_SIZE, height: HANDLE_SIZE }}
              >
                <GripVertical color="#8b8b97" size={16} />
              </Pressable>
            </View>
          </GestureDetector>
        </div>
      )}
      {isPlanning ? (
        <DaySlots
          color={color}
          onCancel={choosing === null ? undefined : () => setChoosing(null)}
          onChoose={day => {
            if (choosing) plan.mutate({ title: choosing, day })
            setChoosing(null)
          }}
        />
      ) : (
        children
      )}
    </>
  )
}
