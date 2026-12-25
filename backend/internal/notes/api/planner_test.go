package api

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"sync"
	"testing"

	"github.com/nihiluis/memoneo/backend/internal/notes/datastore"
)

const plannerPath = "/planner/items/" + noteID

func plannerInput(baseVersion int, payload string) map[string]any {
	return map[string]any{"base_version": baseVersion, "payload": payload, "payload_iv": "iv"}
}

func newPlannerTestServer(t *testing.T) *testServer {
	t.Helper()
	s := newDatabaseTestServer(t)
	store, err := datastore.NewService(os.Getenv("TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer store.DB.Close()
	if _, err := store.DB.ExecContext(context.Background(), "TRUNCATE planner_items"); err != nil {
		t.Fatal(err)
	}
	return s
}

func decodePlannerItem(t *testing.T, rec *httptest.ResponseRecorder) PlannerItemResponse {
	t.Helper()
	var item PlannerItemResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &item); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
	return item
}

func TestPlannerValidation(t *testing.T) {
	s := newTestServer(t, nil)
	token := s.token(t, userA)

	for name, tc := range map[string]struct {
		path string
		body map[string]any
	}{
		"malformed id":          {"/planner/items/nope", plannerInput(0, "x")},
		"missing base version":  {plannerPath, map[string]any{"payload": "x", "payload_iv": "iv"}},
		"negative base version": {plannerPath, plannerInput(-1, "x")},
		"missing payload":       {plannerPath, map[string]any{"base_version": 0, "payload_iv": "iv"}},
	} {
		t.Run(name, func(t *testing.T) {
			if rec := s.do(t, http.MethodPut, tc.path, token, tc.body, nil); rec.Code != http.StatusUnprocessableEntity {
				t.Fatalf("status = %d, want 422 (%s)", rec.Code, rec.Body.String())
			}
		})
	}
	if rec := s.do(t, http.MethodGet, "/planner/items", "", nil, nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestPlannerLifecycle(t *testing.T) {
	s := newPlannerTestServer(t)
	tokenA, tokenB := s.token(t, userA), s.token(t, userB)
	put := func(token string, body map[string]any, wantStatus int) PlannerItemResponse {
		t.Helper()
		rec := s.do(t, http.MethodPut, plannerPath, token, body, nil)
		if rec.Code != wantStatus {
			t.Fatalf("status = %d, want %d (%s)", rec.Code, wantStatus, rec.Body.String())
		}
		return decodePlannerItem(t, rec)
	}

	put(tokenA, plannerInput(3, "ghost"), http.StatusNotFound)
	if item := put(tokenA, plannerInput(0, "first"), http.StatusOK); item.Version != 1 || item.Payload != "first" || item.ID != noteID {
		t.Fatalf("created %+v", item)
	}
	if item := put(tokenA, plannerInput(0, "again"), http.StatusConflict); item.Version != 1 || item.Payload != "first" {
		t.Fatalf("repeated create returned %+v", item)
	}
	if item := put(tokenA, plannerInput(1, "second"), http.StatusOK); item.Version != 2 || item.Payload != "second" {
		t.Fatalf("updated %+v", item)
	}
	if item := put(tokenA, plannerInput(1, "stale"), http.StatusConflict); item.Version != 2 || item.Payload != "second" {
		t.Fatalf("stale update returned %+v", item)
	}

	// The same id is a separate item for another user.
	put(tokenB, plannerInput(2, "hijacked"), http.StatusNotFound)
	put(tokenB, plannerInput(0, "own"), http.StatusOK)

	deletion := map[string]any{"base_version": 2, "payload": "leak", "payload_iv": "iv", "deleted": true}
	if item := put(tokenA, deletion, http.StatusOK); item.Version != 3 || !item.Deleted || item.Payload != "" || item.PayloadIV != "" {
		t.Fatalf("deleted %+v", item)
	}
	var listed []PlannerItemResponse
	s.do(t, http.MethodGet, "/planner/items", tokenA, nil, &listed)
	if len(listed) != 1 || !listed[0].Deleted || listed[0].Version != 3 {
		t.Fatalf("listed %+v", listed)
	}
	if item := put(tokenA, plannerInput(3, "restored"), http.StatusOK); item.Deleted || item.Version != 4 {
		t.Fatalf("restored %+v", item)
	}
}

func TestPlannerConcurrentWriters(t *testing.T) {
	s := newPlannerTestServer(t)
	token := s.token(t, userA)

	for baseVersion := range 3 {
		const writers = 8
		codes := make([]int, writers)
		var group sync.WaitGroup
		for i := range writers {
			group.Go(func() {
				codes[i] = s.do(t, http.MethodPut, plannerPath, token, plannerInput(baseVersion, "x"), nil).Code
			})
		}
		group.Wait()

		saved := 0
		for _, code := range codes {
			if code == http.StatusOK {
				saved++
			} else if code != http.StatusConflict {
				t.Fatalf("unexpected status %d", code)
			}
		}
		if saved != 1 {
			t.Fatalf("base version %d was saved %d times: %v", baseVersion, saved, codes)
		}
	}
}
