import type { PathTreeNode } from "./pathTree"

export function getFolderNoteIds(folder: PathTreeNode<{ id: string }>) {
  const ids: string[] = []

  function visit(node: PathTreeNode<{ id: string }>) {
    node.notes.forEach(note => ids.push(note.id))
    node.folders.forEach(visit)
  }

  visit(folder)
  return ids
}

export function getTransferSelectionState(
  selected: ReadonlySet<string>,
  ids: readonly string[]
): boolean | "mixed" {
  const count = ids.filter(id => selected.has(id)).length
  if (!count) return false
  return count === ids.length ? true : "mixed"
}

export function toggleTransferSelection(
  selected: ReadonlySet<string>,
  ids: readonly string[]
) {
  const next = new Set(selected)
  if (getTransferSelectionState(selected, ids) === true) {
    ids.forEach(id => next.delete(id))
  } else {
    ids.forEach(id => next.add(id))
  }
  return next
}
