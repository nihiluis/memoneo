#!/bin/sh
set -eu
if [ "${1:-}" = "healthcheck" ]; then
  exec /app/memoneo healthcheck
fi
case "${TRANSCRIBE_ENABLED:-false}" in
  true|TRUE|True|1|t|T)
    if [ "${ASR_DOWNLOAD_MODELS:-true}" = "true" ]; then
      /app/download-models.sh /models
    fi
    ;;
esac
exec /app/memoneo "$@"
