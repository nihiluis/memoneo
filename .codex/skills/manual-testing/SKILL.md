---
name: manual-testing
description: Run Memoneo locally with a ready-made test user and password, and check behavior in the real web app and CLI. Use when asked to manually test, reproduce or verify a change to the web app, CLI, login, notes, or sync between devices, or to run backend tests that need Postgres.
---

# Manual testing

Starts a throwaway Postgres, the backend and the web app from the current
worktree, with a signed-up test user. It needs no Docker and never reads
`backend/.env`, so it cannot touch the user's own database. For Android UI, use
the `android-ui-testing` skill.

## Start and stop

Run from the repository root:

```sh
node .codex/skills/manual-testing/scripts/stack.mjs start
```

The first run downloads Postgres and installs it in `.cache/manual-test/`. If
`frontend/node_modules` is missing, run `pnpm install --frozen-lockfile` in
`frontend` and `pnpm --filter @memoneo/shared build` first.

| | |
|---|---|
| Web app | http://localhost:18081 |
| Email | `agent@memoneo.test` |
| Password | `memoneo-test-password` |
| Backend | http://localhost:18080 (`/auth`, `/api`) |

Other commands: `status`, `restart-backend` (rebuilds after Go changes), `stop`,
`reset` (stops and deletes the test database), and `start --no-web`.

- The user usually has their own app on ports 8080 and 8081. Don't test there or
  stop it. If a port is taken, for example by another worktree's stack, set
  `MANUAL_TEST_PORT=18180` for **every** command, including `remote.mjs`.
- Use these credentials only on this local stack. Never create this user on
  another server or enter the user's own credentials.
- Login allows 10 attempts per minute, and each `remote.mjs` call uses one.
  A 429 response means wait a minute.

## Use the web app

Use `agent-browser` with its own session, so other browser sessions stay
untouched. Refs like `@e3` change after every page change; take a new snapshot.

```sh
export AGENT_BROWSER_SESSION=memoneo-test
agent-browser open http://localhost:18081/auth/login
agent-browser snapshot -i
agent-browser find placeholder "Enter your email" fill agent@memoneo.test
agent-browser find placeholder "Enter your password" fill memoneo-test-password
agent-browser find role button click --name "Sign In"
agent-browser fill textarea "New text"
agent-browser find role button click --name "Save note"
agent-browser screenshot "$PWD/.cache/manual-test/result.png"
```

Notes are stored in the browser, so a second session name acts as a second
device: `agent-browser --session memoneo-test-b open …`.

## Act as another device

`remote.mjs` signs in as the test user and changes notes on the server directly,
including encryption. It prints all remote notes afterwards.

```sh
R=.codex/skills/manual-testing/scripts/remote.mjs
node $R create "Shared" "original text"
node $R edit "Shared" "changed elsewhere"
node $R list
```

It also has `rename`, `move` and `clear`; run it without arguments for usage.

## Check note sync

Run these after changing sync or the note editor. "Sync all" is on the page
opened by the drawer's Sync button; "Sync note" is in a note's options.

1. **Conflict:** sync a note, save a local edit, `edit` it remotely, then Sync
   all. The note has the remote text, a "(conflict …)" copy has the local text,
   and the page reports it. A second sync uploads the copy.
2. **Open editor:** with the note open and saved, `edit` it remotely, then Sync
   note. The editor shows the remote text.
3. **Unsaved text:** type without saving, `edit` remotely, then Sync note. The
   editor keeps the text. Save, then Sync all: the result is a conflict copy,
   and the server still has the remote text.
4. **No false conflicts:** edit, save and Sync note three times. The version
   rises by one each time and no copy appears.

Always confirm the server side with `remote.mjs list`, not just the UI message.

## Use the CLI

Run it in a directory of its own, whose `config.json` points at the stack:

```sh
CLI="$PWD/frontend/apps/cli/bin/run.js"
(cd frontend && pnpm build:cli)
mkdir -p .cache/manual-test/cli/notes && cd .cache/manual-test/cli
echo '{"baseDirectory":"notes","defaultDirectory":"","authApiUrl":{"prod":"http://localhost:18080/auth"},"apiUrl":{"prod":"http://localhost:18080/api"}}' > config.json
node "$CLI" init -m agent@memoneo.test -p memoneo-test-password
node "$CLI" sync
```

`sync` asks y/n questions, so drive it with `expect` and answer each `y/n`.
Check that a file edited while a question is open keeps that edit. Delete the
directory after `stack.mjs reset`, because its key and IDs belong to the old user.

## Backend tests with Postgres

Database tests are skipped unless `TEST_DATABASE_URL` is set. They delete all
notes in that database, so use the separate one shown by `stack.mjs status`:

```sh
cd backend
TEST_DATABASE_URL='postgres://postgres:postgres@127.0.0.1:18082/memoneo_test?sslmode=disable' go test ./internal/notes/...
```

## Finish

Close the browser session with `agent-browser close` and run `stack.mjs stop`.
In the report, say which steps you ran and what the server contained.
