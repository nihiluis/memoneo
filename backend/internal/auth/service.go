// Package auth composes authentication without owning an HTTP listener.
package auth

import (
	"context"
	"fmt"
	"net/http"

	"github.com/golang-jwt/jwt/v5"
	"github.com/nihiluis/memoneo/backend/internal/auth/api"
	"github.com/nihiluis/memoneo/backend/internal/auth/configs"
	"github.com/nihiluis/memoneo/backend/internal/auth/datastore"
	_ "github.com/nihiluis/memoneo/backend/internal/auth/docs"
	"github.com/nihiluis/memoneo/backend/internal/auth/logger"
	"github.com/nihiluis/memoneo/backend/internal/auth/migrations"
	"github.com/nihiluis/memoneo/backend/internal/auth/server"
	postgresauth "github.com/nihiluis/memoneo/backend/internal/auth/services/auth/postgres"
	"github.com/nihiluis/memoneo/backend/internal/auth/services/enckeys"
)

type Service struct {
	Handler http.Handler
	Keyfunc jwt.Keyfunc
	Close   func()
}

// @title Memoneo Auth API
// @version 0.0.0
// @description Memoneo authentication and encrypted key API.
// @BasePath /
// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
func New(ctx context.Context) (_ *Service, err error) {
	logger := logger.NewService()
	configs := configs.NewService()

	pgConfig := configs.Datastore()
	authConfig := configs.Auth()
	httpConfig := configs.HTTP()
	apiConfig := configs.API()

	datastore, err := datastore.NewService(pgConfig)
	if err != nil {
		return nil, fmt.Errorf("Unable to load postgres data: %w", err)
	}
	defer func() {
		if err != nil {
			datastore.DB.Close()
		}
	}()

	if err := datastore.RunMigrations(ctx, migrations.Migrations); err != nil {
		return nil, fmt.Errorf("Unable to run auth migrations: %w", err)
	}

	authService, err := postgresauth.NewService(logger, datastore, authConfig)
	if err != nil {
		return nil, fmt.Errorf("Unable to load auth service: %w", err)
	}

	enckeys, err := enckeys.NewService(logger, datastore)
	if err != nil {
		return nil, fmt.Errorf("Unable to load enckeys service: %w", err)
	}

	server, err := server.NewEchoService(logger, httpConfig)
	if err != nil {
		return nil, fmt.Errorf("Unable to load http server: %w", err)
	}

	api, err := api.NewService(logger, authService, apiConfig, authConfig, enckeys)
	if err != nil {
		return nil, fmt.Errorf("Unable to load api service: %w", err)
	}
	api.AddHandlers(server)

	publicKey := authService.PublicKey()
	kid := authService.PublicJWK()["kid"]
	return &Service{
		Handler: server.Echo,
		Keyfunc: signingKeyfunc(publicKey, kid),
		Close:   func() { datastore.DB.Close(); logger.Zap.Sync() },
	}, nil
}

// signingKeyfunc binds verification to this process's signing key.
func signingKeyfunc(publicKey interface{}, kid string) jwt.Keyfunc {
	return func(token *jwt.Token) (interface{}, error) {
		if token.Method != jwt.SigningMethodRS256 || token.Header["kid"] != kid {
			return nil, fmt.Errorf("unknown signing key or algorithm")
		}
		return publicKey, nil
	}
}
