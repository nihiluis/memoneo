package api

import (
	"errors"
	"fmt"
	"io"
	"net/http"

	"github.com/gofrs/uuid/v5"
	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
	echoMiddleware "github.com/labstack/echo/v4/middleware"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/configs"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/logger"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/store"
	"go.uber.org/zap"
)

type Jobs interface {
	SaveUpload(id string, src io.Reader) error
	Enqueue(id string) error
}

type API struct {
	store  *store.Store
	jobs   Jobs
	logger *logger.Logger
}

type transcriptionResponse struct {
	Message string `json:"message"`
	ID      string `json:"id"`
	Status  string `json:"status"`
	Text    string `json:"text"`
}

func NewService(store *store.Store, jobs Jobs, logger *logger.Logger) *API {
	return &API{store, jobs, logger}
}

func (api *API) AddHandlers(e *echo.Echo, httpConfig *configs.HTTP, authConfig *configs.Auth, keyfunc jwt.Keyfunc) {
	e.Use(echoMiddleware.CORSWithConfig(echoMiddleware.CORSConfig{
		AllowOrigins: httpConfig.AllowOrigins,
		AllowMethods: []string{http.MethodGet, http.MethodPost, http.MethodOptions},
		AllowHeaders: []string{echo.HeaderAuthorization, echo.HeaderContentType},
	}))

	e.GET("/", func(c echo.Context) error {
		return c.JSON(http.StatusOK, echo.Map{"message": "OK"})
	})

	// Public, so the app can discover whether transcription is deployed.
	e.GET("/transcribe/capabilities", func(c echo.Context) error {
		c.Response().Header().Set(echo.HeaderCacheControl, "no-store")
		return c.JSON(http.StatusOK, echo.Map{"transcription": true})
	})

	group := e.Group("/transcribe", jwtAuth(keyfunc, authConfig.Issuer, authConfig.Audience, api.logger))
	bodyLimit := echoMiddleware.BodyLimitWithConfig(echoMiddleware.BodyLimitConfig{Limit: fmt.Sprintf("%dM", httpConfig.MaxUploadMB)})
	// The app posts to /transcribe/ when it has no id yet.
	group.POST("", api.queueTranscription, bodyLimit)
	group.POST("/", api.queueTranscription, bodyLimit)
	group.POST("/:id", api.queueTranscription, bodyLimit)
	group.GET("/:id", api.getTranscription)
}

// queueTranscription stores the uploaded recording and queues it.
// Without an id a new job is created. An existing job is only re-run if it failed;
// otherwise its current status is returned, so retrying a request is harmless.
func (api *API) queueTranscription(c echo.Context) error {
	userID := c.Get(userIDKey).(string)
	ctx := c.Request().Context()

	id := c.Param("id")
	if id == "" {
		id = uuid.Must(uuid.NewV4()).String()
	} else if _, err := uuid.FromString(id); err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"message": "id must be a uuid"})
	}

	existing, err := api.store.Get(ctx, id)
	switch {
	case errors.Is(err, store.ErrNotFound):
	case err != nil:
		return err
	case existing.UserID != userID:
		// Don't reveal that someone else's job exists.
		return c.JSON(http.StatusNotFound, echo.Map{"message": "transcription not found"})
	case existing.Status != store.StatusFailed:
		return c.JSON(http.StatusOK, response(existing))
	}

	fileHeader, err := c.FormFile("file")
	if err != nil {
		return c.JSON(http.StatusBadRequest, echo.Map{"message": "multipart field 'file' is required"})
	}
	file, err := fileHeader.Open()
	if err != nil {
		return err
	}
	defer file.Close()

	if err := api.jobs.SaveUpload(id, file); err != nil {
		return err
	}
	if err := api.store.Queue(ctx, id, userID); err != nil {
		return err
	}
	if err := api.jobs.Enqueue(id); err != nil {
		api.logger.Zap.Warnw("Unable to enqueue", zap.String("id", id), zap.Error(err))
		api.store.Fail(ctx, id, err.Error())
		return c.JSON(http.StatusServiceUnavailable, echo.Map{"message": err.Error()})
	}

	return c.JSON(http.StatusOK, transcriptionResponse{Message: "OK", ID: id, Status: store.StatusQueued})
}

func (api *API) getTranscription(c echo.Context) error {
	userID := c.Get(userIDKey).(string)

	job, err := api.store.Get(c.Request().Context(), c.Param("id"))
	if errors.Is(err, store.ErrNotFound) || (err == nil && job.UserID != userID) {
		return c.JSON(http.StatusNotFound, echo.Map{"message": "transcription not found"})
	}
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, response(job))
}

func response(job *store.Job) transcriptionResponse {
	return transcriptionResponse{Message: "OK", ID: job.ID, Status: job.Status, Text: job.Text}
}
