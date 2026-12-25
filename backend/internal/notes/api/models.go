package api

import (
	"fmt"
	"time"

	"github.com/nihiluis/memoneo/backend/internal/notes/store"
)

// Pointer fields without omitempty must be present in the request but may be empty.
// validate:"required" also marks a field as required in the generated OpenAPI spec.

type NoteInput struct {
	ID       string  `json:"id" validate:"required,uuid" format:"uuid"`
	UserID   *string `json:"user_id,omitempty" validate:"omitempty,uuid" format:"uuid"`
	Title    string  `json:"title" validate:"required" minLength:"1"`
	Body     *string `json:"body" validate:"required"`
	BodyIV   *string `json:"body_iv" validate:"required"`
	Date     string  `json:"date" validate:"required"`
	Archived *bool   `json:"archived,omitempty"`
	Version  *int    `json:"version,omitempty" validate:"omitempty,min=1" minimum:"1"`
}

type NoteUpdateInput struct {
	ID       *string `json:"id,omitempty" validate:"omitempty,uuid" format:"uuid"`
	UserID   *string `json:"user_id,omitempty" validate:"omitempty,uuid" format:"uuid"`
	Title    *string `json:"title,omitempty" validate:"omitempty,min=1" minLength:"1"`
	Body     *string `json:"body,omitempty"`
	BodyIV   *string `json:"body_iv,omitempty"`
	Date     *string `json:"date,omitempty"`
	Archived *bool   `json:"archived,omitempty"`
	Version  *int    `json:"version,omitempty" validate:"omitempty,min=1" minimum:"1"`

	// The version this update is based on. If the note has another version the
	// update is rejected with 409; otherwise the server increments the version
	// and ignores the version field.
	ExpectedVersion *int `json:"expected_version,omitempty" validate:"omitempty,min=1" minimum:"1"`
}

type ArchiveInput struct {
	Archived *bool `json:"archived,omitempty"`
}

type IDsInput struct {
	IDs []string `json:"ids" validate:"required,dive,uuid" format:"uuid"`
}

type NoteFileInput struct {
	Title  string  `json:"title" validate:"required" minLength:"1"`
	Path   *string `json:"path" validate:"required"`
	NoteID *string `json:"note_id,omitempty" validate:"omitempty,uuid" format:"uuid"`
}

type NoteResponse struct {
	ID        string            `json:"id" validate:"required"`
	UserID    string            `json:"user_id" validate:"required"`
	Title     string            `json:"title" validate:"required"`
	Body      string            `json:"body" validate:"required"`
	BodyIV    string            `json:"body_iv" validate:"required"`
	Date      string            `json:"date" validate:"required"`
	Archived  bool              `json:"archived" validate:"required"`
	Version   int               `json:"version" validate:"required"`
	CreatedAt string            `json:"created_at" validate:"required"`
	UpdatedAt string            `json:"updated_at" validate:"required"`
	File      *NoteFileResponse `json:"file,omitempty"`
}

type NoteFileResponse struct {
	NoteID string `json:"note_id,omitempty"`
	Title  string `json:"title" validate:"required"`
	Path   string `json:"path" validate:"required"`
}

type NoteIDResponse struct {
	ID    string `json:"id" validate:"required"`
	Title string `json:"title" validate:"required"`
}

type DeletedNoteResponse struct {
	ID string `json:"id" validate:"required"`
}

type StatusResponse struct {
	Status string `json:"status" validate:"required" enums:"ok"`
}

type ErrorResponse struct {
	Message string `json:"message" validate:"required"`
}

func (input NoteInput) toNote() (notes.Note, error) {
	date, err := parseDate(input.Date)
	if err != nil {
		return notes.Note{}, err
	}

	note := notes.Note{
		ID:      input.ID,
		Title:   input.Title,
		Body:    *input.Body,
		BodyIV:  *input.BodyIV,
		Date:    date,
		Version: 1,
	}
	if input.Archived != nil {
		note.Archived = *input.Archived
	}
	if input.Version != nil {
		note.Version = *input.Version
	}
	return note, nil
}

func (input NoteUpdateInput) toUpdate() (notes.NoteUpdate, error) {
	update := notes.NoteUpdate{
		Title:    input.Title,
		Body:     input.Body,
		BodyIV:   input.BodyIV,
		Archived: input.Archived,
		Version:  input.Version,

		ExpectedVersion: input.ExpectedVersion,
	}
	if input.Date != nil {
		date, err := parseDate(*input.Date)
		if err != nil {
			return notes.NoteUpdate{}, err
		}
		update.Date = &date
	}
	return update, nil
}

func toNoteResponse(note notes.Note) NoteResponse {
	response := NoteResponse{
		ID:        note.ID,
		UserID:    note.UserID,
		Title:     note.Title,
		Body:      note.Body,
		BodyIV:    note.BodyIV,
		Date:      formatTime(note.Date),
		Archived:  note.Archived,
		Version:   note.Version,
		CreatedAt: formatTime(note.CreatedAt),
		UpdatedAt: formatTime(note.UpdatedAt),
	}
	if note.File != nil {
		file := toNoteFileResponse(*note.File)
		response.File = &file
	}
	return response
}

func toNoteResponses(notes []notes.Note) []NoteResponse {
	responses := make([]NoteResponse, len(notes))
	for i, note := range notes {
		responses[i] = toNoteResponse(note)
	}
	return responses
}

func toNoteFileResponse(file notes.NoteFile) NoteFileResponse {
	return NoteFileResponse{NoteID: file.NoteID, Title: file.Title, Path: file.Path}
}

func toDeletedNoteResponses(ids []string) []DeletedNoteResponse {
	responses := make([]DeletedNoteResponse, len(ids))
	for i, id := range ids {
		responses[i] = DeletedNoteResponse{ID: id}
	}
	return responses
}

// Clients send ISO 8601 timestamps or plain dates from note metadata.
var dateLayouts = []string{time.RFC3339Nano, "2006-01-02T15:04:05.999999999", "2006-01-02"}

func parseDate(value string) (time.Time, error) {
	for _, layout := range dateLayouts {
		if date, err := time.Parse(layout, value); err == nil {
			return date, nil
		}
	}
	return time.Time{}, fmt.Errorf("invalid date %q", value)
}

// formatTime matches JavaScript's Date.toISOString, which clients already parse.
func formatTime(t time.Time) string {
	return t.UTC().Format("2006-01-02T15:04:05.000Z")
}
