// Package store keeps transcription jobs in SQLite.
package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	_ "modernc.org/sqlite"
)

const (
	StatusQueued    = "QUEUED"
	StatusCompleted = "COMPLETED"
	StatusFailed    = "FAILED"
)

var ErrNotFound = errors.New("job not found")

type Job struct {
	ID        string
	UserID    string
	Status    string
	Text      string
	Error     string
	CreatedAt time.Time
	UpdatedAt time.Time
}

type Store struct {
	db *sql.DB
}

func Open(path string) (*Store, error) {
	db, err := sql.Open("sqlite", path+"?_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)")
	if err != nil {
		return nil, err
	}
	// One writer at a time; the load is a handful of requests per minute at most.
	db.SetMaxOpenConns(1)

	_, err = db.Exec(`
		CREATE TABLE IF NOT EXISTS jobs (
			id         TEXT PRIMARY KEY,
			user_id    TEXT NOT NULL,
			status     TEXT NOT NULL CHECK (status IN ('QUEUED', 'COMPLETED', 'FAILED')),
			text       TEXT NOT NULL DEFAULT '',
			error      TEXT NOT NULL DEFAULT '',
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`)
	if err != nil {
		db.Close()
		return nil, err
	}
	return &Store{db: db}, nil
}

func (s *Store) Close() error {
	return s.db.Close()
}

// Queue creates the job, or resets an existing one back to QUEUED.
func (s *Store) Queue(ctx context.Context, id string, userID string) error {
	now := time.Now().Unix()
	_, err := s.db.ExecContext(ctx, `
		INSERT INTO jobs (id, user_id, status, created_at, updated_at) VALUES (?, ?, 'QUEUED', ?, ?)
		ON CONFLICT (id) DO UPDATE SET status = 'QUEUED', text = '', error = '', updated_at = excluded.updated_at`,
		id, userID, now, now)
	return err
}

func (s *Store) Get(ctx context.Context, id string) (*Job, error) {
	var job Job
	var createdAt, updatedAt int64
	err := s.db.QueryRowContext(ctx,
		`SELECT id, user_id, status, text, error, created_at, updated_at FROM jobs WHERE id = ?`, id,
	).Scan(&job.ID, &job.UserID, &job.Status, &job.Text, &job.Error, &createdAt, &updatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	job.CreatedAt = time.Unix(createdAt, 0)
	job.UpdatedAt = time.Unix(updatedAt, 0)
	return &job, nil
}

func (s *Store) Complete(ctx context.Context, id string, text string) error {
	_, err := s.db.ExecContext(ctx,
		`UPDATE jobs SET status = 'COMPLETED', text = ?, error = '', updated_at = ? WHERE id = ?`,
		text, time.Now().Unix(), id)
	return err
}

func (s *Store) Fail(ctx context.Context, id string, reason string) error {
	_, err := s.db.ExecContext(ctx,
		`UPDATE jobs SET status = 'FAILED', text = '', error = ?, updated_at = ? WHERE id = ?`,
		reason, time.Now().Unix(), id)
	return err
}

// QueuedIDs returns queued jobs oldest first, for resuming after a restart.
func (s *Store) QueuedIDs(ctx context.Context) ([]string, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id FROM jobs WHERE status = 'QUEUED' ORDER BY updated_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// DeleteUpdatedBefore removes jobs not touched since cutoff and returns their ids.
func (s *Store) DeleteUpdatedBefore(ctx context.Context, cutoff time.Time) ([]string, error) {
	rows, err := s.db.QueryContext(ctx, `DELETE FROM jobs WHERE updated_at < ? RETURNING id`, cutoff.Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}
