# @memoneo/backend

## 0.1.0

### Minor Changes

- 0d9d685: Rewrite the notes API in Go. The HTTP contract is unchanged, migrations run on startup, and notes owned by another user can no longer be overwritten through an upsert.
- 0d9d685: Add a unified backend binary and container with separate auth, notes, and optional transcription packages in one Go module. Mount all APIs on one port and wire JWT verification in process. Update Compose deployment and web proxy configuration.

  Consolidate all backend dependencies and release metadata under `backend/` and use the `github.com/nihiluis/memoneo/backend` module path.
