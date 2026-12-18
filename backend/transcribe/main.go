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
	"github.com/nihiluis/memoneo2/transcribe/internal/configs"
	"github.com/nihiluis/memoneo2/transcribe/service"
)

func main() {
	if err := godotenv.Load(".env"); err != nil && !errors.Is(err, os.ErrNotExist) {
		panic(err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	jwks, err := keyfunc.NewDefaultCtx(ctx, []string{configs.LoadAuth().JWKSURL})
	if err != nil {
		panic(err)
	}
	handler, closeService, err := service.New(ctx, jwks.Keyfunc)
	if err != nil {
		panic(err)
	}
	defer closeService()
	port := configs.LoadHTTP().Port
	server := &http.Server{Addr: ":" + port, Handler: handler, ReadHeaderTimeout: 10 * time.Second}
	go func() {
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			fmt.Fprintln(os.Stderr, err)
			stop()
		}
	}()
	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		server.Close()
	}
}
