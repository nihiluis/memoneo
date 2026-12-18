---
"@memoneo/backend": minor
"@memoneo/shared": patch
---

Rewrite the notes API in Go. The HTTP contract is unchanged, migrations run on startup, and notes owned by another user can no longer be overwritten through an upsert.
