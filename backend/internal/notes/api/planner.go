package api

import (
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/nihiluis/memoneo/backend/internal/notes/store"
)

type PlannerItemInput struct {
	// BaseVersion is the version the change is based on, or 0 for a new item.
	BaseVersion *int   `json:"base_version" validate:"required,min=0" minimum:"0"`
	Payload     string `json:"payload" validate:"required_unless=Deleted true"`
	PayloadIV   string `json:"payload_iv" validate:"required_unless=Deleted true"`
	Deleted     bool   `json:"deleted"`
}

type PlannerItemResponse struct {
	ID        string `json:"id" validate:"required"`
	Payload   string `json:"payload" validate:"required"`
	PayloadIV string `json:"payload_iv" validate:"required"`
	Version   int    `json:"version" validate:"required"`
	Deleted   bool   `json:"deleted" validate:"required"`
}

// listPlannerItems godoc
// @Summary List the user's planner items, including markers of deleted ones
// @ID getPlannerItems
// @Security BearerAuth
// @Produce json
// @Success 200 {array} PlannerItemResponse
// @Failure 401 {object} ErrorResponse
// @Router /planner/items [get]
func (api *API) listPlannerItems(c echo.Context) error {
	items, err := api.notes.ListPlannerItems(c.Request().Context(), userID(c))
	if err != nil {
		return err
	}
	responses := make([]PlannerItemResponse, len(items))
	for i, item := range items {
		responses[i] = toPlannerItemResponse(item)
	}
	return c.JSON(http.StatusOK, responses)
}

// savePlannerItem godoc
// @Summary Create, change or delete a planner item if it is still at the base version
// @ID putPlannerItemsById
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param id path string true "Item id" format(uuid)
// @Param item body PlannerItemInput true "Item"
// @Success 200 {object} PlannerItemResponse
// @Failure 401 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse "The base version is set but the item does not exist"
// @Failure 409 {object} PlannerItemResponse "The stored item, which has another version"
// @Failure 422 {object} ErrorResponse
// @Router /planner/items/{id} [put]
func (api *API) savePlannerItem(c echo.Context) error {
	id, err := api.noteIDParam(c)
	if err != nil {
		return err
	}
	var input PlannerItemInput
	if err := api.bind(c, &input); err != nil {
		return err
	}

	item := notes.PlannerItem{
		UserID:    userID(c),
		ID:        id,
		Payload:   input.Payload,
		PayloadIV: input.PayloadIV,
		Deleted:   input.Deleted,
	}
	if input.Deleted {
		item.Payload, item.PayloadIV = "", ""
	}

	stored, saved, err := api.notes.SavePlannerItem(c.Request().Context(), item, *input.BaseVersion)
	if err != nil {
		return err
	}
	if stored == nil {
		return c.JSON(http.StatusNotFound, ErrorResponse{Message: "planner item not found"})
	}
	if !saved {
		return c.JSON(http.StatusConflict, toPlannerItemResponse(*stored))
	}
	return c.JSON(http.StatusOK, toPlannerItemResponse(*stored))
}

func toPlannerItemResponse(item notes.PlannerItem) PlannerItemResponse {
	return PlannerItemResponse{
		ID:        item.ID,
		Payload:   item.Payload,
		PayloadIV: item.PayloadIV,
		Version:   item.Version,
		Deleted:   item.Deleted,
	}
}
