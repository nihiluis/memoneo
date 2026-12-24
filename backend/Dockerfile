FROM golang:1.27.5 AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download && go mod verify
COPY . /src
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/memoneo ./cmd/memoneo

FROM debian:trixie-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd app && useradd -m -g app app
WORKDIR /app
COPY --from=builder /out/memoneo /app/memoneo
ENV PORT=8080
USER app
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s CMD ["/app/memoneo", "healthcheck"]
ENTRYPOINT ["/app/memoneo"]
