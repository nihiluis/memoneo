---
"@memoneo/backend": minor
"@memoneo/auth": patch
"@memoneo/api": patch
---

Add a unified backend binary and container with separate auth, notes, and optional transcription modules. Mount all APIs on one port and wire JWT verification in process. Update Compose deployment and web proxy configuration.
