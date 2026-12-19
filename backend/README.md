# Backend

The backend is one Go module (`github.com/nihiluis/memoneo/backend`), one
process, one image and one port (`8080`). Code is separated into internal domain
packages:

```text
backend/
  go.mod
  go.sum
  Dockerfile
  package.json
  cmd/memoneo/           # startup, routing composition, signals and shutdown
  internal/
    auth/               # accounts, sessions, signing and encryption keys
    notes/              # encrypted notes and sync
    transcribe/         # uploads, queued recognition and result storage
    router/             # HTTP prefix routing
  scripts/              # container startup, model download and OpenAPI generation
```

Auth and notes use PostgreSQL with separate migration tables. Transcription uses
SQLite, ffmpeg and sherpa-onnx. Each domain exposes a constructor and keeps its
handlers, configuration and storage code inside its own package tree. There are
no standalone service commands, nested Go modules or local module replacements.

The server mounts `/auth/`, `/api/` and `/transcribe/`, stripping the prefix
before dispatch. For example, login is `POST /auth/login` and the existing auth
check is `GET /auth/auth`. Notes and authentication still enforce their own JWT
issuer, audience and algorithm checks. The combined process passes auth's public
key directly to the other packages; it does not fetch its own JWKS over HTTP.

`GET /health` is available after migrations and enabled packages initialize.
It is a process health check, not a continuous database availability check.
All HTTP traffic drains before resources are closed. Transcription workers stop
before their model and SQLite store are released; in-flight native inference
may delay shutdown until it finishes.

## Run

From `backend/`:

```sh
go run ./cmd/memoneo
```

Set `DATABASE_URL` (or the existing `DB_*` options), `AUTH_JWT_SIGNING_KEY`
(base64 RSA private key), and `ALLOW_ORIGINS` (origins separated by `|`).
The existing `AUTH_JWT_*`, `AUTH_TOKEN_TTL` and `AUTH_COOKIE_DOMAIN` settings apply.
Keep the deployed signing key and database to preserve accounts and tokens.
See `.env.example`. `PORT` defaults to `8080`.

Transcription defaults to disabled and returns HTTP 503 at `/transcribe/`.
The public `GET /transcribe/capabilities` endpoint reports `{ "transcription": true }`
only when the transcription module is initialized. The app checks this endpoint
before offering transcription or dictation; unavailable or older backends keep these controls hidden.
Set `TRANSCRIBE_ENABLED=true` to enable it. The model paths, ASR options, upload
limits and job settings retain their existing environment variables. Persist
`/data` and `/models`. Native sherpa libraries are linked even when transcription
is disabled; a local build needs CGO and its platform libraries. Models are only
loaded when enabled.

From the repository root:

```sh
docker build -t memoneo-backend:local backend
```

The image includes ffmpeg and sherpa libraries. On first start with transcription
enabled, it downloads the default model to `/models`. For custom or preloaded
models set `ASR_DOWNLOAD_MODELS=false` and supply `ASR_MODEL_DIR` and
`ASR_VAD_MODEL`. Health checks allow ten minutes in Dokploy for the first download.
Use `backend/docker-compose.yml` for a local PostgreSQL deployment, or
`deploy/dokploy/compose.yaml` for the external database deployment.

## Checks and releases

Run once from `backend/`:

```sh
go test ./...
go vet ./...
go build ./...
```

Use `gofmt -l backend` from the repository root to check formatting. A
`backend@vX.Y.Z` release builds and publishes
`ghcr.io/nihiluis/memoneo-backend:vX.Y.Z`. Select `@memoneo/backend` in Changesets
for changes that need to ship in the combined image, including changes inside
the domain packages. The backend has one release package; standalone API and
auth releases have been retired.

Deploy the updated web image together with the backend image: its Nginx config
uses the `backend:8080` service instead of the former `api` and `auth` services.
Configure CLI URLs with `/api/` and `/auth/` suffixes; transcription clients use
`/transcribe/`. The public auth and notes URLs stay the same when using the web
proxy. The legacy local Compose used separate host ports and Traefik hostnames;
users of those endpoints must update their URLs or add ingress routes to the
appropriate prefixes on the combined server.

To regenerate both API schemas and copy them to the shared frontend package:

```sh
cd backend
sh scripts/generate-openapi.sh
```

Previous local API/auth `.env` files and obsolete build caches are preserved in
`.cache/legacy-backend/` at the repository root. Configure `backend/.env` using
`backend/.env.example` for the unified process; keep the existing signing key and
database settings when migrating a local setup.
