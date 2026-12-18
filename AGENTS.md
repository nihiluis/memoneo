# Principles

- Use unit tests with Vitest where possible.
- Refactor and split logic into multiple files when they grow too large.
- Run tests, typecheck, and lint for every change. For Go modules, run `go test ./...`, `go vet ./...`, and `go build ./...`; check formatting with `gofmt -l`.

# Worktrees

- Use Treehouse to acquire and manage worktrees for new development tasks. Run commands from the repository root or an existing worktree.
- Inspect `treehouse status` before acquiring a worktree. Continue an existing task in its assigned worktree.
- For a new non-interactive task, run `treehouse get --lease --json --lease-holder <task-name>` and use the returned worktree path. Add `--no-fetch` when working offline.
- Keep each task's changes in its leased worktree. Do not edit another agent's worktree or create worktrees with `git worktree add`.
- Commit and merge or otherwise preserve the work before returning a lease with `treehouse return <path>`. Returning a worktree can terminate processes and clean its files; do not use `--force` to discard unmerged work.
- If Treehouse is unavailable or blocked by permissions, report the limitation and preserve the current worktree.

# Shared agent instructions

`AGENTS.md` is the canonical instruction file. `CLAUDE.md` is a relative symlink to it so Claude reads the same instructions. Keep the symlink rather than duplicating these rules.
