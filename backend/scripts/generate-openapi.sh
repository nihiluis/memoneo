#!/bin/sh
# Run from backend/. Each domain keeps its own API schema and Swagger instance.
set -eu
export GOCACHE="${GOCACHE:-$PWD/.cache/go-build}"
for domain in notes auth; do
  instance=$domain
  if [ "$domain" = notes ]; then instance=api; fi
  output="internal/$domain/docs"
  go tool swag init --v3.1 --parseInternal --instanceName "$instance" \
    --generalInfo service.go --dir "internal/$domain" --outputTypes go,json --output "$output"
  mv "$output/${instance}_docs.go" "$output/docs.go"
  mv "$output/${instance}_swagger.json" "$output/swagger.json"
done
cp internal/notes/docs/swagger.json ../frontend/packages/shared/openapi.json
cp internal/auth/docs/swagger.json ../frontend/packages/shared/auth-openapi.json
