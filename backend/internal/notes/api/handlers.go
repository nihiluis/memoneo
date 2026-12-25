package api

import (
	"errors"
	"net/http"

	"github.com/go-playground/validator/v10"
	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
	echoMiddleware "github.com/labstack/echo/v4/middleware"
	"github.com/nihiluis/memoneo/backend/internal/notes/configs"
	"github.com/nihiluis/memoneo/backend/internal/notes/logger"
	"github.com/nihiluis/memoneo/backend/internal/notes/store"
	echoSwagger "github.com/swaggo/echo-swagger"
)

type API struct {
	notes    *notes.Store
	logger   *logger.Logger
	validate *validator.Validate
}

func NewService(notes *notes.Store, logger *logger.Logger) *API {
	return &API{notes: notes, logger: logger, validate: validator.New()}
}

// AddHandlers adds the echo handlers that are part of this package.
func (api *API) AddHandlers(e *echo.Echo, httpConfig *configs.HTTP, authConfig *configs.Auth, keyfunc jwt.Keyfunc) {
	e.Use(echoMiddleware.CORSWithConfig(echoMiddleware.CORSConfig{
		AllowOrigins: httpConfig.AllowOrigins,
		AllowMethods: []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete, http.MethodOptions},
		AllowHeaders: []string{echo.HeaderAuthorization, echo.HeaderContentType},
	}))

	e.GET("/", api.health)
	e.GET("/health", api.health)
	e.GET("/swagger/*", echoSwagger.EchoWrapHandlerV3(echoSwagger.InstanceName("api")))

	authed := e.Group("", jwtAuth(keyfunc, authConfig.Issuer, authConfig.Audience, api.logger))
	authed.GET("/notes", api.listNotes)
	authed.GET("/notes/ids", api.listNoteIDs)
	authed.POST("/notes/bulk", api.upsertNotes)
	authed.PUT("/note", api.upsertNote)
	authed.PUT("/notes/:id", api.updateNote)
	authed.PATCH("/notes/:id/archive", api.archiveNote)
	authed.DELETE("/notes", api.deleteNotes)
	authed.POST("/notes/archive", api.archiveNotes)
	authed.PUT("/notes/:id/file", api.upsertNoteFile)
	authed.GET("/planner/todos", api.listTodos)
	authed.PUT("/planner/todos/:id", api.saveTodo)
	authed.GET("/planner/goals", api.listGoals)
	authed.PUT("/planner/goals/:id", api.saveGoal)
	authed.GET("/planner/goal-folders", api.listGoalFolders)
	authed.PUT("/planner/goal-folders/:id", api.saveGoalFolder)
}

// health godoc
// @Summary Health check
// @ID getHealth
// @Produce json
// @Success 200 {object} StatusResponse
// @Router /health [get]
func (api *API) health(c echo.Context) error {
	return c.JSON(http.StatusOK, StatusResponse{Status: "ok"})
}

// listNotes godoc
// @Summary List the user's notes that are not archived
// @ID getNotes
// @Security BearerAuth
// @Produce json
// @Success 200 {array} NoteResponse
// @Failure 401 {object} ErrorResponse
// @Router /notes [get]
func (api *API) listNotes(c echo.Context) error {
	notes, err := api.notes.List(c.Request().Context(), userID(c))
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, toNoteResponses(notes))
}

// listNoteIDs godoc
// @Summary List the ids and titles of the user's notes that are not archived
// @ID getNotesIds
// @Security BearerAuth
// @Produce json
// @Success 200 {array} NoteIDResponse
// @Failure 401 {object} ErrorResponse
// @Router /notes/ids [get]
func (api *API) listNoteIDs(c echo.Context) error {
	ids, err := api.notes.ListIDs(c.Request().Context(), userID(c))
	if err != nil {
		return err
	}
	responses := make([]NoteIDResponse, len(ids))
	for i, id := range ids {
		responses[i] = NoteIDResponse{ID: id.ID, Title: id.Title}
	}
	return c.JSON(http.StatusOK, responses)
}

// upsertNotes godoc
// @Summary Create or replace several notes
// @ID postNotesBulk
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param notes body []NoteInput true "Notes"
// @Success 200 {array} NoteResponse
// @Failure 401 {object} ErrorResponse
// @Failure 422 {object} ErrorResponse
// @Router /notes/bulk [post]
func (api *API) upsertNotes(c echo.Context) error {
	var inputs []NoteInput
	if err := api.bind(c, &inputs); err != nil {
		return err
	}
	if err := api.validate.Var(inputs, "dive"); err != nil {
		return validationError(err)
	}

	rows := make([]notes.Note, len(inputs))
	for i, input := range inputs {
		row, err := input.toNote()
		if err != nil {
			return validationError(err)
		}
		rows[i] = row
	}

	upserted, err := api.notes.Upsert(c.Request().Context(), userID(c), rows)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, toNoteResponses(upserted))
}

// upsertNote godoc
// @Summary Create or replace a note
// @ID putNote
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param note body NoteInput true "Note"
// @Success 200 {object} NoteResponse
// @Failure 401 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse "The note belongs to another user"
// @Failure 422 {object} ErrorResponse
// @Router /note [put]
func (api *API) upsertNote(c echo.Context) error {
	var input NoteInput
	if err := api.bind(c, &input); err != nil {
		return err
	}
	row, err := input.toNote()
	if err != nil {
		return validationError(err)
	}

	upserted, err := api.notes.Upsert(c.Request().Context(), userID(c), []notes.Note{row})
	if err != nil {
		return err
	}
	if len(upserted) == 0 {
		return c.JSON(http.StatusNotFound, ErrorResponse{Message: "note not found"})
	}
	return c.JSON(http.StatusOK, toNoteResponse(upserted[0]))
}

// updateNote godoc
// @Summary Update some fields of a note
// @ID putNotesById
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param id path string true "Note id" format(uuid)
// @Param note body NoteUpdateInput true "Fields to update"
// @Success 200 {object} NoteResponse
// @Failure 401 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 409 {object} ErrorResponse "The note is not at the expected version"
// @Failure 422 {object} ErrorResponse
// @Router /notes/{id} [put]
func (api *API) updateNote(c echo.Context) error {
	id, err := api.noteIDParam(c)
	if err != nil {
		return err
	}
	var input NoteUpdateInput
	if err := api.bind(c, &input); err != nil {
		return err
	}
	update, err := input.toUpdate()
	if err != nil {
		return validationError(err)
	}

	return api.respondWithUpdate(c, id, update)
}

// archiveNote godoc
// @Summary Archive or unarchive a note
// @ID patchNotesByIdArchive
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param id path string true "Note id" format(uuid)
// @Param archive body ArchiveInput true "Archived state, defaults to true"
// @Success 200 {object} NoteResponse
// @Failure 401 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 422 {object} ErrorResponse
// @Router /notes/{id}/archive [patch]
func (api *API) archiveNote(c echo.Context) error {
	id, err := api.noteIDParam(c)
	if err != nil {
		return err
	}
	var input ArchiveInput
	if err := api.bind(c, &input); err != nil {
		return err
	}
	archived := true
	if input.Archived != nil {
		archived = *input.Archived
	}

	return api.respondWithUpdate(c, id, notes.NoteUpdate{Archived: &archived})
}

// deleteNotes godoc
// @Summary Delete notes
// @ID deleteNotes
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param ids body IDsInput true "Note ids"
// @Success 200 {array} DeletedNoteResponse
// @Failure 401 {object} ErrorResponse
// @Failure 422 {object} ErrorResponse
// @Router /notes [delete]
func (api *API) deleteNotes(c echo.Context) error {
	var input IDsInput
	if err := api.bind(c, &input); err != nil {
		return err
	}

	deleted, err := api.notes.Delete(c.Request().Context(), userID(c), input.IDs)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, toDeletedNoteResponses(deleted))
}

// archiveNotes godoc
// @Summary Archive notes
// @ID postNotesArchive
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param ids body IDsInput true "Note ids"
// @Success 200 {array} DeletedNoteResponse
// @Failure 401 {object} ErrorResponse
// @Failure 422 {object} ErrorResponse
// @Router /notes/archive [post]
func (api *API) archiveNotes(c echo.Context) error {
	var input IDsInput
	if err := api.bind(c, &input); err != nil {
		return err
	}

	archived, err := api.notes.Archive(c.Request().Context(), userID(c), input.IDs)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, toDeletedNoteResponses(archived))
}

// upsertNoteFile godoc
// @Summary Set the file location of a note
// @ID putNotesByIdFile
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param id path string true "Note id" format(uuid)
// @Param file body NoteFileInput true "File data"
// @Success 200 {object} NoteFileResponse
// @Failure 401 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 422 {object} ErrorResponse
// @Router /notes/{id}/file [put]
func (api *API) upsertNoteFile(c echo.Context) error {
	id, err := api.noteIDParam(c)
	if err != nil {
		return err
	}
	var input NoteFileInput
	if err := api.bind(c, &input); err != nil {
		return err
	}

	file, err := api.notes.UpsertFile(c.Request().Context(), userID(c), notes.NoteFile{
		NoteID: id,
		Title:  input.Title,
		Path:   *input.Path,
	})
	if err != nil {
		return err
	}
	if file == nil {
		return c.JSON(http.StatusNotFound, ErrorResponse{Message: "note not found"})
	}
	return c.JSON(http.StatusOK, toNoteFileResponse(*file))
}

func (api *API) respondWithUpdate(c echo.Context, id string, update notes.NoteUpdate) error {
	note, err := api.notes.Update(c.Request().Context(), userID(c), id, update)
	if errors.Is(err, notes.ErrVersionConflict) {
		return c.JSON(http.StatusConflict, ErrorResponse{Message: "note was changed since the expected version"})
	}
	if err != nil {
		return err
	}
	if note == nil {
		return c.JSON(http.StatusNotFound, ErrorResponse{Message: "note not found"})
	}
	return c.JSON(http.StatusOK, toNoteResponse(*note))
}

// bind decodes the JSON body into target and validates it if it is a struct.
func (api *API) bind(c echo.Context, target any) error {
	if err := (&echo.DefaultBinder{}).BindBody(c, target); err != nil {
		return err
	}
	if err := api.validate.Struct(target); err != nil {
		if _, ok := err.(*validator.InvalidValidationError); ok {
			return nil
		}
		return validationError(err)
	}
	return nil
}

func (api *API) noteIDParam(c echo.Context) (string, error) {
	id := c.Param("id")
	if err := api.validate.Var(id, "uuid"); err != nil {
		return "", validationError(err)
	}
	return id, nil
}

func validationError(err error) error {
	return echo.NewHTTPError(http.StatusUnprocessableEntity, err.Error())
}

func userID(c echo.Context) string {
	return c.Get(userIDKey).(string)
}
