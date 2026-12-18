FROM golang:1.27.5 AS builder

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download && go mod verify

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/app .

FROM debian:bookworm-slim

# Needed for TLS connections to an external Postgres or auth service.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN groupadd app && useradd -m -g app -l app

WORKDIR /app
COPY --from=builder /out/app /app/app

ENV PORT=8073

USER app
EXPOSE 8073
CMD ["/app/app"]
