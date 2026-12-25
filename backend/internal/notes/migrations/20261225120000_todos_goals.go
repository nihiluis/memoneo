package migrations

import (
	"context"

	"github.com/uptrace/bun"
)

var plannerTables = []string{"todos", "goals"}

func init() {
	Migrations.MustRegister(createPlannerTables, dropPlannerTables)
}

func createPlannerTables(ctx context.Context, db *bun.DB) error {
	// Unreleased predecessor of both tables, which only exists in development databases.
	if _, err := db.NewRaw(`DROP TABLE IF EXISTS planner_items`).Exec(ctx); err != nil {
		return err
	}
	for _, table := range plannerTables {
		if err := createPlannerTable(ctx, db, table); err != nil {
			return err
		}
	}
	return nil
}

func createPlannerTable(ctx context.Context, db *bun.DB, table string) error {
	_, err := db.NewRaw(`CREATE TABLE IF NOT EXISTS ? (
			user_id uuid NOT NULL,
			id uuid NOT NULL,
			payload text NOT NULL,
			payload_iv text NOT NULL,
			version integer DEFAULT 1 NOT NULL,
			deleted boolean DEFAULT false NOT NULL,
			created_at timestamptz DEFAULT now() NOT NULL,
			updated_at timestamptz DEFAULT now() NOT NULL,
			PRIMARY KEY (user_id, id)
		)`, bun.Ident(table)).Exec(ctx)
	return err
}

func dropPlannerTables(ctx context.Context, db *bun.DB) error {
	for _, table := range plannerTables {
		if _, err := db.NewRaw(`DROP TABLE IF EXISTS ?`, bun.Ident(table)).Exec(ctx); err != nil {
			return err
		}
	}
	return nil
}
