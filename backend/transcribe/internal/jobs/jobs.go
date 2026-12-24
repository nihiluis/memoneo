// Package jobs runs queued transcriptions one at a time and cleans up old results.
package jobs

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"time"

	"github.com/nihiluis/memoneo/backend/transcribe/internal/asr"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/audio"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/logger"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/store"
	"go.uber.org/zap"
)

type Decoder interface {
	Decode(ctx context.Context, path string) ([]float32, error)
}

type Runner struct {
	store       *store.Store
	transcriber asr.Transcriber
	decoder     Decoder
	logger      *logger.Logger
	uploadDir   string
	resultTTL   time.Duration
	queue       chan string
}

func NewRunner(store *store.Store, transcriber asr.Transcriber, decoder Decoder, logger *logger.Logger,
	dataDir string, resultTTL time.Duration) (*Runner, error) {
	uploadDir := filepath.Join(dataDir, "uploads")
	if err := os.MkdirAll(uploadDir, 0o700); err != nil {
		return nil, err
	}
	return &Runner{
		store:       store,
		transcriber: transcriber,
		decoder:     decoder,
		logger:      logger,
		uploadDir:   uploadDir,
		resultTTL:   resultTTL,
		queue:       make(chan string, 1024),
	}, nil
}

// SaveUpload stores the recording for job id, replacing any previous one.
func (r *Runner) SaveUpload(id string, src io.Reader) error {
	tmp, err := os.CreateTemp(r.uploadDir, id+".*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())

	if _, err := io.Copy(tmp, src); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), r.uploadPath(id))
}

// Enqueue schedules a job whose upload was saved and whose row is QUEUED.
func (r *Runner) Enqueue(id string) error {
	select {
	case r.queue <- id:
		return nil
	default:
		return errors.New("transcription queue is full")
	}
}

// Run processes jobs until ctx is cancelled. Jobs left QUEUED by a previous run are resumed first.
func (r *Runner) Run(ctx context.Context) {
	ids, err := r.store.QueuedIDs(ctx)
	if err != nil {
		r.logger.Zap.Errorw("Unable to load queued jobs", zap.Error(err))
	}
	for _, id := range ids {
		if err := r.Enqueue(id); err != nil {
			r.fail(ctx, id, err)
		}
	}
	if len(ids) > 0 {
		r.logger.Zap.Infow("Resumed queued jobs", "count", len(ids))
	}

	cleanupCtx, cancelCleanup := context.WithCancel(ctx)
	cleanupDone := make(chan struct{})
	go func() { defer close(cleanupDone); r.cleanupLoop(cleanupCtx) }()
	defer func() { cancelCleanup(); <-cleanupDone }()

	for {
		select {
		case <-ctx.Done():
			return
		case id := <-r.queue:
			r.process(ctx, id)
		}
	}
}

func (r *Runner) process(ctx context.Context, id string) {
	defer os.Remove(r.uploadPath(id))

	job, err := r.store.Get(ctx, id)
	if err != nil || job.Status != store.StatusQueued {
		// Deleted by cleanup, or already handled.
		return
	}

	start := time.Now()
	samples, err := r.decoder.Decode(ctx, r.uploadPath(id))
	if err != nil {
		if errors.Is(err, audio.ErrTooLong) {
			r.fail(ctx, id, err)
		} else {
			r.fail(ctx, id, fmt.Errorf("unable to decode audio: %w", err))
		}
		return
	}

	text, err := r.transcriber.Transcribe(samples)
	if err != nil {
		r.fail(ctx, id, fmt.Errorf("unable to transcribe: %w", err))
		return
	}

	if err := r.store.Complete(ctx, id, text); err != nil {
		r.logger.Zap.Errorw("Unable to save transcript", zap.String("id", id), zap.Error(err))
		return
	}
	audioSeconds := float64(len(samples)) / asr.SampleRate
	r.logger.Zap.Infow("Transcribed",
		zap.String("id", id),
		zap.Float64("audioSeconds", audioSeconds),
		zap.Duration("took", time.Since(start)))
}

func (r *Runner) fail(ctx context.Context, id string, reason error) {
	r.logger.Zap.Warnw("Transcription failed", zap.String("id", id), zap.Error(reason))
	if err := r.store.Fail(ctx, id, reason.Error()); err != nil {
		r.logger.Zap.Errorw("Unable to mark job failed", zap.String("id", id), zap.Error(err))
	}
}

func (r *Runner) cleanupLoop(ctx context.Context) {
	ticker := time.NewTicker(10 * time.Minute)
	defer ticker.Stop()
	for {
		r.cleanup(ctx)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (r *Runner) cleanup(ctx context.Context) {
	ids, err := r.store.DeleteUpdatedBefore(ctx, time.Now().Add(-r.resultTTL))
	if err != nil {
		r.logger.Zap.Errorw("Unable to clean up jobs", zap.Error(err))
		return
	}
	for _, id := range ids {
		os.Remove(r.uploadPath(id))
	}
	if len(ids) > 0 {
		r.logger.Zap.Infow("Cleaned up old jobs", "count", len(ids))
	}
}

func (r *Runner) uploadPath(id string) string {
	return filepath.Join(r.uploadDir, id)
}
