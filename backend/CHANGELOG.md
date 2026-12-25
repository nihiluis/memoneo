# @memoneo/backend

## 0.1.0

### Minor Changes

- 0d9d685: Rewrite the notes API in Go. The HTTP contract is unchanged, migrations run on startup, and notes owned by another user can no longer be overwritten through an upsert.
- 2d3bd01: Sync planner to-dos and goals between devices, merging offline edits and offering both versions when they conflict. Planner items can be deleted, and the planner has its own sidebar.
- 5f708ea: Give to-dos a due date, add Today and Upcoming views to the planner, and simplify adding and editing planner items. To-dos and goals are now stored and synced separately.
- 7440799: Organize goals in folders and drag them into order. Completed goals stay in their folder: those from earlier days are hidden, and can be shown from the menu of the Goals view. Today and Upcoming are now part of Todos, and completed items show when they were completed. Deploy the backend before the app, as goal folders have their own endpoint.
- 54c5739: Keep both versions when a note was edited on two devices. Sync no longer replaces the newer remote text: it keeps that version in the note and saves the local text as a conflict copy. The open editor also shows text downloaded by a sync, and edited titles are now uploaded.

  Text saved while a note is syncing is no longer overwritten: it is uploaded by the next sync, or the note is skipped with a message.

  `memoneo sync` follows the same rules. It also applies remote changes when nothing changed locally, respects "n" when asked to write local files, and no longer replaces untracked files on download.

  `PUT /notes/{id}` accepts `expected_version` and responds with 409 if the note has another version. Deploy the backend before the app and CLI; older backends ignore the field and cannot detect simultaneous uploads.

- ac37dcf: Run transcription as its own Go service on port 8075 instead of inside the backend. `TRANSCRIBE_ENABLED` is gone.
- 0d9d685: Add a unified backend binary and container with separate auth, notes, and optional transcription packages in one Go module. Mount all APIs on one port and wire JWT verification in process. Update Compose deployment and web proxy configuration.

  Consolidate all backend dependencies and release metadata under `backend/` and use the `github.com/nihiluis/memoneo/backend` module path.
