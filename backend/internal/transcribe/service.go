// Package transcribe composes transcribe without owning an HTTP listener.
package transcribe

import (
	"context"
	"fmt"
	"os"
	"path/filepath"

	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"github.com/nihiluis/memoneo/backend/internal/transcribe/api"
	"github.com/nihiluis/memoneo/backend/internal/transcribe/asr"
	"github.com/nihiluis/memoneo/backend/internal/transcribe/audio"
	"github.com/nihiluis/memoneo/backend/internal/transcribe/configs"
	"github.com/nihiluis/memoneo/backend/internal/transcribe/jobs"
	"github.com/nihiluis/memoneo/backend/internal/transcribe/logger"
	"github.com/nihiluis/memoneo/backend/internal/transcribe/store"
	"go.uber.org/zap"
)

func New(ctx context.Context, keyfunc jwt.Keyfunc) (_ *echo.Echo, cleanup func(), err error) {
	logger := logger.NewService()
	httpConfig := configs.LoadHTTP()
	authConfig := configs.LoadAuth()
	jobsConfig := configs.LoadJobs()
	asrConfig := configs.LoadASR()

	if err := os.MkdirAll(jobsConfig.DataDir, 0o700); err != nil {
		return nil, nil, fmt.Errorf("Unable to create data dir: %w", err)
	}
	store, err := store.Open(filepath.Join(jobsConfig.DataDir, "transcribe.db"))
	if err != nil {
		return nil, nil, fmt.Errorf("Unable to open database: %w", err)
	}
	defer func() {
		if err != nil {
			store.Close()
		}
	}()

	logger.Zap.Infow("Loading ASR model", zap.String("type", asrConfig.ModelType), zap.String("dir", asrConfig.ModelDir))
	recognizer, err := asr.New(asrConfig)
	if err != nil {
		return nil, nil, fmt.Errorf("Unable to load ASR model: %w", err)
	}
	defer func() {
		if err != nil {
			recognizer.Close()
		}
	}()

	decoder := &audio.Decoder{SampleRate: asr.SampleRate, MaxSeconds: jobsConfig.MaxAudioSeconds}
	runner, err := jobs.NewRunner(store, recognizer, decoder, logger, jobsConfig.DataDir, jobsConfig.ResultTTL)
	if err != nil {
		return nil, nil, fmt.Errorf("Unable to start job runner: %w", err)
	}

	e := echo.New()
	e.HideBanner = true
	e.HidePort = true
	e.Use(middleware.Recover())
	api.NewService(store, runner, logger).AddHandlers(e, httpConfig, authConfig, keyfunc)

	workerCtx, cancel := context.WithCancel(ctx)
	done := make(chan struct{})
	go func() { defer close(done); runner.Run(workerCtx) }()
	return e, func() { cancel(); <-done; recognizer.Close(); store.Close(); logger.Zap.Sync() }, nil
}
