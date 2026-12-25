FROM golang:1.27.5 AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download && go mod verify
COPY . .
# sherpa-onnx is linked through cgo; its shared libraries ship inside the Go module.
RUN CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o /out/transcribe . \
 && mkdir -p /out/lib \
 && cp "$(go list -m -f '{{.Dir}}' github.com/k2-fsa/sherpa-onnx-go-linux)"/lib/"$(uname -m)"-unknown-linux-gnu/*.so /out/lib/

# Same Debian release as the golang image, so the glibc the binary was built against is present.
FROM debian:trixie-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg curl bzip2 ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd app && useradd -m -g app app \
 && mkdir -p /data /models && chown app:app /data /models
WORKDIR /app
COPY --from=builder /out/transcribe /app/transcribe
COPY --from=builder /out/lib /app/lib
COPY scripts/download-models.sh /app/download-models.sh
ENV PORT=8075 LD_LIBRARY_PATH=/app/lib \
 DATA_DIR=/data \
 ASR_MODEL_DIR=/models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8 \
 ASR_VAD_MODEL=/models/silero_vad.onnx
USER app
EXPOSE 8075
VOLUME ["/data", "/models"]
# The first start downloads the model, so allow it plenty of time.
HEALTHCHECK --interval=10s --timeout=5s --start-period=10m CMD curl -fsS "http://127.0.0.1:$PORT/" || exit 1
# Set ASR_DOWNLOAD_MODELS=false when supplying custom or preloaded models.
CMD ["sh", "-c", "if [ \"${ASR_DOWNLOAD_MODELS:-true}\" = true ]; then /app/download-models.sh /models || exit 1; fi; exec /app/transcribe"]
