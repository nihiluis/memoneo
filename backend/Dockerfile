FROM golang:1.27.5 AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download && go mod verify
COPY . /src
RUN CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o /out/memoneo ./cmd/memoneo \
 && mkdir -p /out/lib \
 && cp "$(go list -m -f '{{.Dir}}' github.com/k2-fsa/sherpa-onnx-go-linux)"/lib/"$(uname -m)"-unknown-linux-gnu/*.so /out/lib/

FROM debian:trixie-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg curl bzip2 ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd app && useradd -m -g app app \
 && mkdir -p /data /models && chown app:app /data /models
WORKDIR /app
COPY --from=builder /out/memoneo /app/memoneo
COPY --from=builder /out/lib /app/lib
COPY scripts/download-models.sh /app/download-models.sh
COPY scripts/entrypoint.sh /app/entrypoint.sh
ENV PORT=8080 TRANSCRIBE_ENABLED=false LD_LIBRARY_PATH=/app/lib \
 DATA_DIR=/data \
 ASR_MODEL_DIR=/models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8 \
 ASR_VAD_MODEL=/models/silero_vad.onnx
USER app
EXPOSE 8080
VOLUME ["/data", "/models"]
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s CMD ["/app/memoneo", "healthcheck"]
ENTRYPOINT ["sh", "/app/entrypoint.sh"]
