package notes

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/uptrace/bun"
)

// PlannerItem is an encrypted to-do or goal. Deleted items stay behind as
// markers without a payload, so that other devices learn about the deletion.
type PlannerItem struct {
	bun.BaseModel `bun:"table:planner_items,alias:planner_item"`

	UserID    string    `bun:"user_id,pk,type:uuid"`
	ID        string    `bun:"id,pk,type:uuid"`
	Payload   string    `bun:"payload,notnull"`
	PayloadIV string    `bun:"payload_iv,notnull"`
	Version   int       `bun:"version,notnull"`
	Deleted   bool      `bun:"deleted,notnull"`
	CreatedAt time.Time `bun:"created_at,nullzero,notnull,default:current_timestamp"`
	UpdatedAt time.Time `bun:"updated_at,nullzero,notnull,default:current_timestamp"`
}

// ListPlannerItems includes the markers of deleted items.
func (store *Store) ListPlannerItems(ctx context.Context, userID string) ([]PlannerItem, error) {
	items := []PlannerItem{}
	err := store.db.NewSelect().
		Model(&items).
		Where("planner_item.user_id = ?", userID).
		Scan(ctx)
	return items, err
}

// SavePlannerItem writes the item only if its stored version is still
// baseVersion, where 0 means that it must not exist yet. The check and the write
// are a single statement, so concurrent writers cannot overwrite each other.
// If saved is false, the returned item is the stored one, or nil if there is none.
func (store *Store) SavePlannerItem(ctx context.Context, item PlannerItem, baseVersion int) (_ *PlannerItem, saved bool, err error) {
	result := new(PlannerItem)
	if baseVersion == 0 {
		item.Version = 1
		err = store.db.NewInsert().
			Model(&item).
			On("CONFLICT (user_id, id) DO NOTHING").
			Returning("*").
			Scan(ctx, result)
	} else {
		err = store.db.NewUpdate().
			Model((*PlannerItem)(nil)).
			Set("payload = ?", item.Payload).
			Set("payload_iv = ?", item.PayloadIV).
			Set("deleted = ?", item.Deleted).
			Set("version = planner_item.version + 1").
			Set("updated_at = ?", time.Now()).
			Where("planner_item.user_id = ?", item.UserID).
			Where("planner_item.id = ?", item.ID).
			Where("planner_item.version = ?", baseVersion).
			Returning("*").
			Scan(ctx, result)
	}
	if err == nil {
		return result, true, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return nil, false, err
	}

	current := new(PlannerItem)
	err = store.db.NewSelect().
		Model(current).
		Where("planner_item.user_id = ?", item.UserID).
		Where("planner_item.id = ?", item.ID).
		Scan(ctx)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return current, false, nil
}
