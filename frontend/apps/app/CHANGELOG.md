# @memoneo/app

## 1.1.0

### Minor Changes

- 2d3bd01: Sync planner to-dos and goals between devices, merging offline edits and offering both versions when they conflict. Planner items can be deleted, and the planner has its own sidebar.
- 5f708ea: Give to-dos a due date, add Today and Upcoming views to the planner, and simplify adding and editing planner items. To-dos and goals are now stored and synced separately.
- 7440799: Organize goals in folders and drag them into order. Completed goals stay in their folder: those from earlier days are hidden, and can be shown from the menu of the Goals view. Today and Upcoming are now part of Todos, and completed items show when they were completed. Deploy the backend before the app, as goal folders have their own endpoint.
- 54c5739: Keep both versions when a note was edited on two devices. Sync no longer replaces the newer remote text: it keeps that version in the note and saves the local text as a conflict copy. The open editor also shows text downloaded by a sync, and edited titles are now uploaded.

  Text saved while a note is syncing is no longer overwritten: it is uploaded by the next sync, or the note is skipped with a message.

  `memoneo sync` follows the same rules. It also applies remote changes when nothing changed locally, respects "n" when asked to write local files, and no longer replaces untracked files on download.

  `PUT /notes/{id}` accepts `expected_version` and responds with 409 if the note has another version. Deploy the backend before the app and CLI; older backends ignore the field and cannot detect simultaneous uploads.

- a2ccc43: Give notes a more playful look: every folder has its own color, and Save turns into a raised button when there is something to save. Drag notes into other folders or into the bin, and undo both. On the web, drag a line of a note onto Today, Tomorrow or Next week to add it to the planner.

### Patch Changes

- 26b1e06: Remove the browser focus outline from the note title and show unsaved changes as a blue dot instead of text.
- Updated dependencies [0d9d685]
- Updated dependencies [2d3bd01]
- Updated dependencies [5f708ea]
- Updated dependencies [7440799]
- Updated dependencies [54c5739]
  - @memoneo/shared@0.1.0

## 1.0.2

### Patch Changes

- 91e4df3: app fixes

## 1.0.1

### Patch Changes

- d9aef26: Update TypeScript tooling and shared generated types.
- Updated dependencies [d9aef26]
  - @memoneo/shared@0.0.1
