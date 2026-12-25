import { useAtom, useAtomValue } from "jotai"
import { Eye, EyeOff, FolderPlus, Pencil } from "lucide-react-native"
import { useState } from "react"
import { Pressable, View } from "react-native"

import { Accordion } from "@/components/reusables/Accordion"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import {
  getGoalTreeRows,
  getVisibleGoals,
  moveGoal,
  parseGoalTargetId,
  type GoalPlacement,
} from "@/lib/planner/goalTree"
import type { Goal, PlannerConflict } from "@/lib/planner/items"
import { useToday } from "@/lib/planner/useToday"

import { GoalFolderForm } from "./GoalFolderForm"
import { GoalFolderRow } from "./GoalFolderRow"
import { GoalRow } from "./GoalRow"
import { collapsedGoalFoldersAtom, showHiddenGoalsAtom } from "./goalViewState"
import { NoGoalFolderDropArea } from "./NoGoalFolderDropArea"
import { OptionsMenu } from "./OptionsMenu"
import { PlannerComposer } from "./PlannerComposer"
import { PlannerRow } from "./PlannerRow"
import type { PlannerListProps } from "./TodoList"

/** The one form that is open: for an existing item, or for a new one inside `parentId`. */
type OpenForm = { kind: "edit"; id: string } | { kind: "goal" | "folder"; parentId?: string }

type GoalListProps = PlannerListProps & {
  /** Resolves once the goals are in their new place, or could not be moved. */
  onMove: (placements: GoalPlacement[]) => Promise<void>
}

export function GoalList({ items, saving, onChange, onMove }: GoalListProps) {
  const { t } = useI18n()
  const today = useToday()
  const showHidden = useAtomValue(showHiddenGoalsAtom)
  const [collapsed, setCollapsed] = useAtom(collapsedGoalFoldersAtom)
  const [form, setForm] = useState<OpenForm>()
  const rows = getGoalTreeRows(items, { collapsed, showHidden })
  const { completed } = getVisibleGoals(items, showHidden)
  const closeForm = () => setForm(undefined)

  function setFolderCollapsed(id: string, isCollapsed: boolean) {
    setCollapsed(current => {
      const next = new Set(current)
      if (isCollapsed) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function openFormIn(kind: "goal" | "folder", parentId: string) {
    setFolderCollapsed(parentId, false)
    setForm({ kind, parentId })
  }

  async function dropGoal(goal: Goal, targetId: string) {
    const target = parseGoalTargetId(targetId)
    if (!target) return
    const placements = moveGoal(items, goal.id, target)
    if (placements.length) await onMove(placements)
    if ("folderId" in target) setFolderCollapsed(target.folderId, false)
  }

  function renderGoal(goal: Goal & { conflict?: PlannerConflict }) {
    const isEditing = form?.kind === "edit" && form.id === goal.id
    const edit = () => setForm({ kind: "edit", id: goal.id })
    const row = {
      item: goal,
      today,
      disabled: saving,
      editing: isEditing,
      onEdit: edit,
      onCancel: closeForm,
      onChange,
      menu: (
        <OptionsMenu
          label={t("drawer.optionsFor", { title: goal.title })}
          disabled={saving}
          options={[
            { label: t("common.edit"), icon: Pencil, onPress: edit },
            goal.hidden
              ? { label: t("common.unhide"), icon: Eye, onPress: () => onChange({ action: "unhide", item: goal }) }
              : { label: t("common.hide"), icon: EyeOff, onPress: () => onChange({ action: "hide", item: goal }) },
          ]}
        />
      ),
    }
    // Selecting text in the form must not pick the goal up.
    return goal.completedAt !== null || isEditing
      ? <PlannerRow key={goal.id} {...row} />
      : <GoalRow key={goal.id} {...row} item={goal} onDrop={targetId => dropGoal(goal, targetId)} />
  }

  /** The form for a new goal or folder at the top of `parentId`. */
  function renderNewForm(parentId: string) {
    if (!form || form.kind === "edit" || form.parentId !== parentId) return null
    return form.kind === "goal" ? (
      <PlannerComposer
        open
        type="goal"
        folderId={parentId}
        today={today}
        disabled={saving}
        onClose={closeForm}
        onChange={onChange}
      />
    ) : (
      <GoalFolderForm
        submitLabel={t("planner.addFolder")}
        disabled={saving}
        onSubmit={title => onChange({ action: "add", draft: { type: "folder", title, parentId } }, { onSuccess: closeForm })}
        onCancel={closeForm}
      />
    )
  }

  return (
    <View className="gap-5">
      {rows.length === 0 && <MText className="px-2 py-2 text-muted-foreground">{t("planner.noOpenGoals")}</MText>}
      <View>
        {rows.map(row => {
          if (row.kind === "goal") {
            return (
              <View key={row.goal.id} className={row.hidden ? "opacity-50" : undefined} style={{ paddingLeft: getIndent(row.depth) }}>
                {renderGoal(row.goal)}
              </View>
            )
          }
          const { folder } = row
          return (
            <View key={folder.id} style={{ paddingLeft: getIndent(row.depth) }}>
              {form?.kind === "edit" && form.id === folder.id ? (
                <GoalFolderForm
                  initialTitle={folder.title}
                  submitLabel={t("common.save")}
                  disabled={saving}
                  onSubmit={title =>
                    onChange({ action: "edit", original: folder, draft: { type: "folder", title } }, { onSuccess: closeForm })
                  }
                  onCancel={closeForm}
                />
              ) : (
                <GoalFolderRow
                  row={row}
                  expanded={!collapsed.has(folder.id)}
                  disabled={saving}
                  onToggle={() => setFolderCollapsed(folder.id, !collapsed.has(folder.id))}
                  onRename={() => setForm({ kind: "edit", id: folder.id })}
                  onAdd={kind => openFormIn(kind, folder.id)}
                  onChange={onChange}
                />
              )}
              <View style={{ paddingLeft: getIndent(1) }}>{renderNewForm(folder.id)}</View>
            </View>
          )
        })}
        <NoGoalFolderDropArea />
      </View>
      <View>
        <PlannerComposer
          type="goal"
          today={today}
          disabled={saving}
          open={form?.kind === "goal" && !form.parentId}
          onOpen={() => setForm({ kind: "goal" })}
          onClose={closeForm}
          onChange={onChange}
        />
        {form?.kind === "folder" && !form.parentId ? (
          <GoalFolderForm
            submitLabel={t("planner.addFolder")}
            disabled={saving}
            onSubmit={title => onChange({ action: "add", draft: { type: "folder", title } }, { onSuccess: closeForm })}
            onCancel={closeForm}
          />
        ) : (
          <Pressable
            accessibilityLabel={t("planner.addFolder")}
            accessibilityRole="button"
            className="min-h-11 flex-row items-center gap-1 rounded-md hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
            onPress={() => setForm({ kind: "folder" })}
          >
            <View className="w-10 items-center"><FolderPlus size={18} color="#a1a1aa" /></View>
            <MText className="px-2 text-muted-foreground">{t("planner.addFolder")}</MText>
          </Pressable>
        )}
      </View>
      {completed.length > 0 && (
        <Accordion title={t("planner.achievedCount", { count: completed.length })} titleClassName="text-sm font-semibold text-muted-foreground">
          {completed.map(renderGoal)}
        </Accordion>
      )}
    </View>
  )
}

function getIndent(depth: number) {
  return Math.min(depth, 6) * 24
}
