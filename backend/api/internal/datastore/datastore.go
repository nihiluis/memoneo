package datastore

import (
	"context"
	"database/sql"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/dialect/pgdialect"
	"github.com/uptrace/bun/driver/pgdriver"
	"github.com/uptrace/bun/migrate"
)

// The auth service shares this database and uses Bun's default migration tables.
const (
	migrationsTable      = "api_bun_migrations"
	migrationsLocksTable = "api_bun_migration_locks"
)

type Datastore struct {
	DB *bun.DB
}

func NewService(databaseURL string) (*Datastore, error) {
	sqlDB := sql.OpenDB(pgdriver.NewConnector(pgdriver.WithDSN(databaseURL)))
	db := bun.NewDB(sqlDB, pgdialect.New())

	if err := db.Ping(); err != nil {
		_ = db.Close()
		return nil, err
	}

	return &Datastore{DB: db}, nil
}

func (datastore *Datastore) RunMigrations(ctx context.Context, migrations *migrate.Migrations) error {
	migrator := migrate.NewMigrator(datastore.DB, migrations,
		migrate.WithTableName(migrationsTable),
		migrate.WithLocksTableName(migrationsLocksTable))
	if err := migrator.Init(ctx); err != nil {
		return err
	}

	_, err := migrator.Migrate(ctx)
	return err
}
