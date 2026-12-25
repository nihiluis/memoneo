package notes

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/uptrace/bun"
)

// ErrVersionConflict means the note no longer has the version an update expected.
var ErrVersionConflict = errors.New("note version conflict")

type Note struct {
	bun.BaseModel `bun:"table:notes,alias:note"`

	ID        string    `bun:"id,pk,type:uuid"`
	UserID    string    `bun:"user_id,type:uuid,notnull"`
	Title     string    `bun:"title,notnull"`
	Body      string    `bun:"body,notnull"`
	BodyIV    string    `bun:"body_iv,notnull"`
	Date      time.Time `bun:"date,notnull"`
	Archived  bool      `bun:"archived,notnull"`
	Version   int       `bun:"version,notnull"`
	CreatedAt time.Time `bun:"created_at,nullzero,notnull,default:current_timestamp"`
	UpdatedAt time.Time `bun:"updated_at,nullzero,notnull,default:current_timestamp"`

	File *NoteFile `bun:"rel:has-one,join:id=note_id"`
}

type NoteFile struct {
	bun.BaseModel `bun:"table:note_file_data,alias:note_file"`

	NoteID string `bun:"note_id,pk,type:uuid"`
	Title  string `bun:"title,notnull"`
	Path   string `bun:"path,notnull"`
}

type NoteIDAndTitle struct {
	ID    string `bun:"id"`
	Title string `bun:"title"`
}

// NoteUpdate holds the fields of a partial update; nil fields are left unchanged.
type NoteUpdate struct {
	Title    *string
	Body     *string
	BodyIV   *string
	Date     *time.Time
	Archived *bool
	Version  *int

	// ExpectedVersion makes the update conditional: it only applies while the
	// note still has this version, and then increments it. Version is ignored.
	ExpectedVersion *int
}

type Store struct {
	db *bun.DB
}

func NewStore(db *bun.DB) *Store {
	return &Store{db: db}
}

func (store *Store) List(ctx context.Context, userID string) ([]Note, error) {
	notes := []Note{}
	err := store.db.NewSelect().
		Model(&notes).
		Relation("File").
		Where("note.user_id = ?", userID).
		Where("note.archived = false").
		Scan(ctx)
	return notes, err
}

func (store *Store) ListIDs(ctx context.Context, userID string) ([]NoteIDAndTitle, error) {
	ids := []NoteIDAndTitle{}
	err := store.db.NewSelect().
		Model((*Note)(nil)).
		Column("note.id", "note.title").
		Where("note.user_id = ?", userID).
		Where("note.archived = false").
		Scan(ctx, &ids)
	return ids, err
}

// Upsert inserts the notes or updates existing ones. Notes with an id owned by
// another user are skipped and not returned.
func (store *Store) Upsert(ctx context.Context, userID string, notes []Note) ([]Note, error) {
	if len(notes) == 0 {
		return []Note{}, nil
	}

	now := time.Now()
	for i := range notes {
		notes[i].UserID = userID
		notes[i].UpdatedAt = now
	}

	returning := []Note{}
	err := store.db.NewInsert().
		Model(&notes).
		On("CONFLICT (id) DO UPDATE").
		Set("title = EXCLUDED.title").
		Set("body = EXCLUDED.body").
		Set("body_iv = EXCLUDED.body_iv").
		Set("date = EXCLUDED.date").
		Set("archived = EXCLUDED.archived").
		Set("version = EXCLUDED.version").
		Set("updated_at = EXCLUDED.updated_at").
		Where("note.user_id = EXCLUDED.user_id").
		Returning("*").
		Scan(ctx, &returning)
	return returning, err
}

// Update applies a partial update and returns nil if the user has no such note,
// or ErrVersionConflict if the note is not at the expected version.
func (store *Store) Update(ctx context.Context, userID string, id string, update NoteUpdate) (*Note, error) {
	query := store.db.NewUpdate().
		Model((*Note)(nil)).
		Set("updated_at = ?", time.Now()).
		Where("note.id = ?", id).
		Where("note.user_id = ?", userID).
		Returning("*")

	if update.Title != nil {
		query.Set("title = ?", *update.Title)
	}
	if update.Body != nil {
		query.Set("body = ?", *update.Body)
	}
	if update.BodyIV != nil {
		query.Set("body_iv = ?", *update.BodyIV)
	}
	if update.Date != nil {
		query.Set("date = ?", *update.Date)
	}
	if update.Archived != nil {
		query.Set("archived = ?", *update.Archived)
	}
	// The version check and the write are one statement, so concurrent updates
	// expecting the same version cannot both succeed.
	if update.ExpectedVersion != nil {
		query.
			Where("note.version = ?", *update.ExpectedVersion).
			Set("version = note.version + 1")
	} else if update.Version != nil {
		query.Set("version = ?", *update.Version)
	}

	note := new(Note)
	if err := query.Scan(ctx, note); err != nil {
		if !errors.Is(err, sql.ErrNoRows) {
			return nil, err
		}
		if update.ExpectedVersion == nil {
			return nil, nil
		}
		owned, err := store.owns(ctx, userID, id)
		if err != nil || !owned {
			return nil, err
		}
		return nil, ErrVersionConflict
	}
	return note, nil
}

func (store *Store) owns(ctx context.Context, userID string, id string) (bool, error) {
	return store.db.NewSelect().
		Model((*Note)(nil)).
		Where("note.id = ?", id).
		Where("note.user_id = ?", userID).
		Exists(ctx)
}

func (store *Store) Archive(ctx context.Context, userID string, ids []string) ([]string, error) {
	archived := []string{}
	if len(ids) == 0 {
		return archived, nil
	}

	err := store.db.NewUpdate().
		Model((*Note)(nil)).
		Set("archived = true").
		Set("updated_at = ?", time.Now()).
		Where("note.user_id = ?", userID).
		Where("note.id IN (?)", bun.In(ids)).
		Returning("note.id").
		Scan(ctx, &archived)
	return archived, err
}

// Delete removes the user's notes; their file data is removed by the foreign key cascade.
func (store *Store) Delete(ctx context.Context, userID string, ids []string) ([]string, error) {
	deleted := []string{}
	if len(ids) == 0 {
		return deleted, nil
	}

	err := store.db.NewDelete().
		Model((*Note)(nil)).
		Where("note.user_id = ?", userID).
		Where("note.id IN (?)", bun.In(ids)).
		Returning("note.id").
		Scan(ctx, &deleted)
	return deleted, err
}

// UpsertFile stores the file data of a note and returns nil if the user has no such note.
func (store *Store) UpsertFile(ctx context.Context, userID string, file NoteFile) (*NoteFile, error) {
	owned, err := store.owns(ctx, userID, file.NoteID)
	if err != nil || !owned {
		return nil, err
	}

	_, err = store.db.NewInsert().
		Model(&file).
		On("CONFLICT (note_id) DO UPDATE").
		Set("title = EXCLUDED.title").
		Set("path = EXCLUDED.path").
		Returning("*").
		Exec(ctx)
	if err != nil {
		return nil, err
	}
	return &file, nil
}
