export type PathTreeNode<T> = {
  id: string
  name: string
  folders: PathTreeNode<T>[]
  notes: T[]
}

export type PathTreeRow<T> =
  | {
      id: string
      depth: number
      folder: PathTreeNode<T>
      kind: "folder"
    }
  | {
      id: string
      depth: number
      kind: "note"
      note: T
    }

export function buildPathTree<T>(
  notes: T[],
  getPath: (note: T) => string,
  getTitle: (note: T) => string,
  folderPaths: readonly string[] = []
): PathTreeNode<T> {
  const root: PathTreeNode<T> = { id: "", name: "root", folders: [], notes: [] }

  folderPaths.forEach(path => {
    ensureFolderPath(root, getDirectorySegments(path))
  })

  notes.forEach(note => {
    const current = ensureFolderPath(root, getDirectorySegments(getPath(note).trim()))
    current.notes.push(note)
  })

  sortTree(root, getTitle)
  return root
}

export function flattenPathTree<T extends { id: string }>(
  root: PathTreeNode<T>,
  isExpanded: (folderId: string) => boolean
) {
  const rows: PathTreeRow<T>[] = []

  function appendNode(node: PathTreeNode<T>, depth: number) {
    node.folders.forEach(folder => {
      rows.push({
        id: `folder:${folder.id}`,
        depth,
        folder,
        kind: "folder",
      })

      if (isExpanded(folder.id)) {
        appendNode(folder, depth + 1)
      }
    })

    node.notes.forEach(note => {
      rows.push({
        id: `note:${note.id}`,
        depth,
        kind: "note",
        note,
      })
    })
  }

  appendNode(root, 0)
  return rows
}

export function getDirectorySegments(path: string) {
  return path.split(/[\\/]/).filter(Boolean)
}

function ensureFolderPath<T>(root: PathTreeNode<T>, segments: string[]) {
  let current = root

  segments.forEach(segment => {
    let folder = current.folders.find(item => item.name === segment)
    if (!folder) {
      folder = {
        id: getFolderId(current.id, segment),
        name: segment,
        folders: [],
        notes: [],
      }
      current.folders.push(folder)
    }
    current = folder
  })

  return current
}

function sortTree<T>(node: PathTreeNode<T>, getTitle: (note: T) => string) {
  node.folders.sort((a, b) => a.name.localeCompare(b.name))
  node.notes.sort((a, b) => getTitle(a).localeCompare(getTitle(b)))
  node.folders.forEach(folder => sortTree(folder, getTitle))
}

export function getFolderId(parentId: string, segment: string) {
  return parentId ? `${parentId}/${segment}` : segment
}
