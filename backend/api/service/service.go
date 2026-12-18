// Package service composes api without owning an HTTP listener.
package service

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	_ "github.com/nihiluis/memoneo2/api/docs"
	"github.com/nihiluis/memoneo2/api/internal/api"
	"github.com/nihiluis/memoneo2/api/internal/configs"
	"github.com/nihiluis/memoneo2/api/internal/datastore"
	"github.com/nihiluis/memoneo2/api/internal/logger"
	"github.com/nihiluis/memoneo2/api/internal/migrations"
	"github.com/nihiluis/memoneo2/api/internal/notes"
	"go.uber.org/zap"
)

func New(ctx context.Context, keyfunc jwt.Keyfunc) (_ *echo.Echo, cleanup func(), err error) {
	logger := logger.NewService()
	httpConfig := configs.LoadHTTP()
	authConfig := configs.LoadAuth()
	datastoreConfig := configs.LoadDatastore()

	datastore, err := datastore.NewService(datastoreConfig.URL)
	if err != nil {
		return nil, nil, fmt.Errorf("Unable to connect to postgres: %w", err)
	}
	defer func() {
		if err != nil {
			datastore.DB.Close()
		}
	}()

	if err := datastore.RunMigrations(ctx, migrations.Migrations); err != nil {
		return nil, nil, fmt.Errorf("Unable to run api migrations: %w", err)
	}

	e := echo.New()
	e.HideBanner = true
	e.HidePort = true
	e.HTTPErrorHandler = func(err error, c echo.Context) {
		var httpErr *echo.HTTPError
		if !errors.As(err, &httpErr) || httpErr.Code >= http.StatusInternalServerError {
			logger.Zap.Errorw("request failed",
				zap.String("method", c.Request().Method),
				zap.String("path", c.Path()),
				zap.Error(err))
		}
		e.DefaultHTTPErrorHandler(err, c)
	}
	e.Use(middleware.Recover())
	e.Use(middleware.Gzip())
	api.NewService(notes.NewStore(datastore.DB), logger).AddHandlers(e, httpConfig, authConfig, keyfunc)

	return e, func() { datastore.DB.Close(); logger.Zap.Sync() }, nil
}
