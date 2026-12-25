package migrations

import (
	"context"

	"github.com/uptrace/bun"
)

func init() {
	Migrations.MustRegister(
		func(ctx context.Context, db *bun.DB) error {
			return createPlannerTable(ctx, db, "goal_folders")
		},
		func(ctx context.Context, db *bun.DB) error {
			_, err := db.NewRaw(`DROP TABLE IF EXISTS goal_folders`).Exec(ctx)
			return err
		},
	)
}
