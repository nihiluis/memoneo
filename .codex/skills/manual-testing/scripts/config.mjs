import path from "node:path"
import { fileURLToPath } from "node:url"

export const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../.."
)
// .cache/ is ignored by Git, so each worktree has its own stack and data.
export const stateDir = path.join(repoRoot, ".cache/manual-test")

// 18080 backend, 18081 web, 18082 Postgres: clear of `mise run dev`.
const base = Number(process.env.MANUAL_TEST_PORT ?? 18080)
export const ports = { backend: base, web: base + 1, postgres: base + 2 }

export const urls = {
  web: `http://localhost:${ports.web}`,
  auth: `http://localhost:${ports.backend}/auth`,
  api: `http://localhost:${ports.backend}/api`,
  health: `http://localhost:${ports.backend}/health`,
}
export const databaseUrl = name =>
  `postgres://postgres:postgres@127.0.0.1:${ports.postgres}/${name}?sslmode=disable`

// Only valid on the throwaway local stack. Never create it anywhere else.
export const user = {
  mail: "agent@memoneo.test",
  password: "memoneo-test-password",
}
