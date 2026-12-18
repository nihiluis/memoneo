package migrations

import (
	"context"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/migrate"
)

var Migrations = migrate.NewMigrations()

func init() {
	Migrations.MustRegister(initSchema, keepSchema)
}

// initSchema matches the schema previously created by drizzle-kit, so it is a no-op on existing databases.
func initSchema(ctx context.Context, db *bun.DB) error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS notes (
			id uuid PRIMARY KEY NOT NULL,
			user_id uuid NOT NULL,
			title text NOT NULL,
			body text NOT NULL,
			body_iv text NOT NULL,
			date timestamptz NOT NULL,
			archived boolean DEFAULT false NOT NULL,
			version integer DEFAULT 1 NOT NULL,
			created_at timestamptz DEFAULT now() NOT NULL,
			updated_at timestamptz DEFAULT now() NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS note_file_data (
			note_id uuid PRIMARY KEY NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
			title text NOT NULL,
			path text NOT NULL
		)`,
	}

	for _, statement := range statements {
		if _, err := db.NewRaw(statement).Exec(ctx); err != nil {
			return err
		}
	}

	return nil
}

// keepSchema leaves the tables in place on rollback, since they predate this migration.
func keepSchema(ctx context.Context, db *bun.DB) error {
	return nil
}
