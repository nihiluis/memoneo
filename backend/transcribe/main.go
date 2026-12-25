package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/MicahParks/keyfunc/v3"
	"github.com/joho/godotenv"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/configs"
	"github.com/nihiluis/memoneo/backend/transcribe/service"
)

func main() {
	if err := godotenv.Load(".env"); err != nil && !errors.Is(err, os.ErrNotExist) {
		panic(err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	if err := run(ctx); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(ctx context.Context) error {
	// The backend may start later: unknown keys trigger another JWKS fetch.
	jwks, err := keyfunc.NewDefaultCtx(ctx, []string{configs.LoadAuth().JWKSURL})
	if err != nil {
		return fmt.Errorf("Unable to set up JWKS: %w", err)
	}
	handler, closeService, err := service.New(ctx, jwks.Keyfunc)
	if err != nil {
		return err
	}
	defer closeService()

	port := configs.LoadHTTP().Port
	server := &http.Server{Addr: ":" + port, Handler: handler, ReadHeaderTimeout: 10 * time.Second}
	result := make(chan error, 1)
	go func() { result <- server.ListenAndServe() }()
	fmt.Fprintf(os.Stderr, "Memoneo transcribe listening on :%s\n", port)
	select {
	case err := <-result:
		return err
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdownCtx); err != nil {
			server.Close()
			return err
		}
		return nil
	}
}
