package migrations

import (
	"context"

	"github.com/uptrace/bun"
)

func init() {
	Migrations.MustRegister(createPlannerItems, dropPlannerItems)
}

func createPlannerItems(ctx context.Context, db *bun.DB) error {
	_, err := db.NewRaw(`CREATE TABLE IF NOT EXISTS planner_items (
		user_id uuid NOT NULL,
		id uuid NOT NULL,
		payload text NOT NULL,
		payload_iv text NOT NULL,
		version integer DEFAULT 1 NOT NULL,
		deleted boolean DEFAULT false NOT NULL,
		created_at timestamptz DEFAULT now() NOT NULL,
		updated_at timestamptz DEFAULT now() NOT NULL,
		PRIMARY KEY (user_id, id)
	)`).Exec(ctx)
	return err
}

func dropPlannerItems(ctx context.Context, db *bun.DB) error {
	_, err := db.NewRaw(`DROP TABLE IF EXISTS planner_items`).Exec(ctx)
	return err
}
