# Memoneo API

Go REST API for encrypted notes.

Runtime dependencies:
- Postgres
- Auth service JWKS endpoint

Endpoints:
- `GET /health`
- `GET /notes`
- `GET /notes/ids`
- `POST /notes/bulk`
- `PUT /note`
- `PUT /notes/:id`
- `PATCH /notes/:id/archive`
- `POST /notes/archive`
- `DELETE /notes`
- `PUT /notes/:id/file`
- `GET /swagger/index.html`

Run locally with `go run .`; settings are read from `.env` (see `.env.example`).

Database:

Migrations run automatically during service startup. Add schema changes in
`internal/migrations` using Bun's migration registry. The API shares its
database with the auth service, so it tracks its migrations in
`api_bun_migrations`.

Tests:
```bash
go test ./...
# Also run the tests that need Postgres. They truncate the notes table.
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/memoneo_test?sslmode=disable go test ./...
```

OpenAPI:

The spec is generated from the handler annotations into `docs/`:
```bash
go tool swag init --v3.1 --parseInternal --outputTypes go,json --output docs
```
`pnpm build` in `frontend/packages/shared` regenerates it and the client types.

Browser connections:

Set `ALLOW_ORIGINS` to a pipe-separated list of permitted web app origins.
The default permits `http://localhost:8081` and `http://localhost:8080`.
Configure the authentication service to allow the same web app origin.
The web app can save its notes API and authentication base URLs in Settings
and check both services before signing in.
