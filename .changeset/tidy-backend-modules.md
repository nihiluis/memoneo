---
"@memoneo/backend": minor
---

Add a unified backend binary and container with separate auth, notes, and optional transcription packages in one Go module. Mount all APIs on one port and wire JWT verification in process. Update Compose deployment and web proxy configuration.

Consolidate all backend dependencies and release metadata under `backend/` and use the `github.com/nihiluis/memoneo/backend` module path.
