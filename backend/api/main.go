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
	"github.com/nihiluis/memoneo2/api/internal/configs"
	"github.com/nihiluis/memoneo2/api/service"
)

// @title Memoneo API
// @version 2.0.0
// @description Memoneo encrypted notes API.
// @BasePath /
// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
func main() {
	if len(os.Args) > 1 && os.Args[1] == "healthcheck" {
		os.Exit(healthcheck(configs.LoadHTTP().Port))
	}
	if err := loadDotEnv(".env"); err != nil {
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

func healthcheck(port string) int {
	client := http.Client{Timeout: 5 * time.Second}
	res, err := client.Get(fmt.Sprintf("http://127.0.0.1:%s/health", port))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	res.Body.Close()
	if res.StatusCode != http.StatusOK {
		fmt.Fprintln(os.Stderr, "health status", res.StatusCode)
		return 1
	}
	return 0
}

func loadDotEnv(filename string) error {
	err := godotenv.Load(filename)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}
