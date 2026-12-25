# @memoneo/cli

## 0.1.0

### Minor Changes

- 54c5739: Keep both versions when a note was edited on two devices. Sync no longer replaces the newer remote text: it keeps that version in the note and saves the local text as a conflict copy. The open editor also shows text downloaded by a sync, and edited titles are now uploaded.

  Text saved while a note is syncing is no longer overwritten: it is uploaded by the next sync, or the note is skipped with a message.

  `memoneo sync` follows the same rules. It also applies remote changes when nothing changed locally, respects "n" when asked to write local files, and no longer replaces untracked files on download.

  `PUT /notes/{id}` accepts `expected_version` and responds with 409 if the note has another version. Deploy the backend before the app and CLI; older backends ignore the field and cannot detect simultaneous uploads.

### Patch Changes

- Updated dependencies [0d9d685]
- Updated dependencies [2d3bd01]
- Updated dependencies [5f708ea]
- Updated dependencies [7440799]
- Updated dependencies [54c5739]
  - @memoneo/shared@0.1.0

## 0.0.1

### Patch Changes

- d9aef26: Update TypeScript tooling and shared generated types.
- Updated dependencies [d9aef26]
  - @memoneo/shared@0.0.1
