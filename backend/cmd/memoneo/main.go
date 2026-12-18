package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/joho/godotenv"
	auth "github.com/nihiluis/memoneo/backend/internal/auth"
	notes "github.com/nihiluis/memoneo/backend/internal/notes"
	"github.com/nihiluis/memoneo/backend/internal/router"
	transcribe "github.com/nihiluis/memoneo/backend/internal/transcribe"
)

func main() {
	if err := loadDotEnv(".env"); err != nil {
		panic(err)
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	if len(os.Args) > 1 && os.Args[1] == "healthcheck" {
		if err := healthcheck(port); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, port); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(ctx context.Context, port string) error {
	enabled := false
	if value := os.Getenv("TRANSCRIBE_ENABLED"); value != "" {
		var err error
		enabled, err = strconv.ParseBool(value)
		if err != nil {
			return fmt.Errorf("TRANSCRIBE_ENABLED: %w", err)
		}
	}
	// Finish migrations and model initialization before accepting requests.
	authService, err := auth.New(ctx)
	if err != nil {
		return err
	}
	defer authService.Close()
	notesHandler, closeNotes, err := notes.New(ctx, authService.Keyfunc)
	if err != nil {
		return err
	}
	defer closeNotes()
	var transcription http.Handler
	if enabled {
		handler, closeTranscribe, err := transcribe.New(ctx, authService.Keyfunc)
		if err != nil {
			return err
		}
		defer closeTranscribe()
		transcription = handler
	}
	server := &http.Server{
		Addr:              ":" + port,
		Handler:           router.New(authService.Handler, notesHandler, transcription),
		ReadHeaderTimeout: 10 * time.Second,
	}
	result := make(chan error, 1)
	go func() { result <- server.ListenAndServe() }()
	fmt.Fprintf(os.Stderr, "Memoneo listening on :%s (transcription=%t)\n", port, enabled)
	select {
	case err := <-result:
		return err
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdownCtx); err != nil {
			server.Close()
			return err
		}
		return nil
	}
}

func healthcheck(port string) error {
	client := http.Client{Timeout: 5 * time.Second}
	response, err := client.Get("http://127.0.0.1:" + port + "/health")
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("health status %d", response.StatusCode)
	}
	return nil
}

func loadDotEnv(filename string) error {
	err := godotenv.Load(filename)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}
