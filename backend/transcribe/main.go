package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/MicahParks/keyfunc/v3"
	"github.com/joho/godotenv"
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"github.com/nihiluis/memoneo2/transcribe/internal/api"
	"github.com/nihiluis/memoneo2/transcribe/internal/asr"
	"github.com/nihiluis/memoneo2/transcribe/internal/audio"
	"github.com/nihiluis/memoneo2/transcribe/internal/configs"
	"github.com/nihiluis/memoneo2/transcribe/internal/jobs"
	"github.com/nihiluis/memoneo2/transcribe/internal/logger"
	"github.com/nihiluis/memoneo2/transcribe/internal/store"
	"go.uber.org/zap"
)

func main() {
	if err := godotenv.Load(".env"); err != nil && !errors.Is(err, os.ErrNotExist) {
		panic(err)
	}

	logger := logger.NewService()
	httpConfig := configs.LoadHTTP()
	authConfig := configs.LoadAuth()
	jobsConfig := configs.LoadJobs()
	asrConfig := configs.LoadASR()

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	if err := os.MkdirAll(jobsConfig.DataDir, 0o700); err != nil {
		logger.Zap.Panicw("Unable to create data dir", zap.Error(err))
	}
	store, err := store.Open(filepath.Join(jobsConfig.DataDir, "transcribe.db"))
	if err != nil {
		logger.Zap.Panicw("Unable to open database", zap.Error(err))
	}
	defer store.Close()

	logger.Zap.Infow("Loading ASR model", zap.String("type", asrConfig.ModelType), zap.String("dir", asrConfig.ModelDir))
	recognizer, err := asr.New(asrConfig)
	if err != nil {
		logger.Zap.Panicw("Unable to load ASR model", zap.Error(err))
	}
	defer recognizer.Close()

	decoder := &audio.Decoder{SampleRate: asr.SampleRate, MaxSeconds: jobsConfig.MaxAudioSeconds}
	runner, err := jobs.NewRunner(store, recognizer, decoder, logger, jobsConfig.DataDir, jobsConfig.ResultTTL)
	if err != nil {
		logger.Zap.Panicw("Unable to start job runner", zap.Error(err))
	}

	// Fetches the auth service's signing keys lazily and refreshes them in the background.
	jwks, err := keyfunc.NewDefaultCtx(ctx, []string{authConfig.JWKSURL})
	if err != nil {
		logger.Zap.Panicw("Unable to set up JWKS", zap.Error(err))
	}

	e := echo.New()
	e.HideBanner = true
	e.HidePort = true
	e.Use(middleware.Recover())
	api.NewService(store, runner, logger).AddHandlers(e, httpConfig, authConfig, jwks.Keyfunc)

	go runner.Run(ctx)

	go func() {
		logger.Zap.Infow("HTTP server starting", zap.String("port", httpConfig.Port))
		if err := e.Start(fmt.Sprintf(":%s", httpConfig.Port)); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Zap.Errorw("HTTP server stopped", zap.Error(err))
			stop()
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	e.Shutdown(shutdownCtx)
}
