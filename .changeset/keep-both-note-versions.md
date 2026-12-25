---
"@memoneo/backend": minor
"@memoneo/shared": minor
"@memoneo/app": minor
---

Keep both versions when a note was edited on two devices. Sync no longer replaces the newer remote text: it keeps that version in the note and saves the local text as a conflict copy. The open editor also shows text downloaded by a sync, and edited titles are now uploaded.

`PUT /notes/{id}` accepts `expected_version` and responds with 409 if the note has another version. Deploy the backend before the app; older backends ignore the field and cannot detect simultaneous uploads.
