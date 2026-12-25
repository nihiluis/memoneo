package api

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
	"github.com/nihiluis/memoneo/backend/internal/notes/configs"
	"github.com/nihiluis/memoneo/backend/internal/notes/datastore"
	"github.com/nihiluis/memoneo/backend/internal/notes/logger"
	"github.com/nihiluis/memoneo/backend/internal/notes/migrations"
	"github.com/nihiluis/memoneo/backend/internal/notes/store"
)

const (
	issuer        = "memoneo-auth"
	audience      = "memoneo"
	allowedOrigin = "http://localhost:8081"
	userA         = "00000000-0000-4000-8000-00000000000a"
	userB         = "00000000-0000-4000-8000-00000000000b"
	noteID        = "00000000-0000-4000-8000-000000000001"
)

type testServer struct {
	echo *echo.Echo
	key  *rsa.PrivateKey
}

// newTestServer uses a store without a database unless TEST_DATABASE_URL is set.
func newTestServer(t *testing.T, store *notes.Store) *testServer {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	keyfunc := func(*jwt.Token) (any, error) { return &key.PublicKey, nil }

	e := echo.New()
	NewService(store, logger.NewService()).AddHandlers(e,
		&configs.HTTP{AllowOrigins: []string{allowedOrigin}},
		&configs.Auth{Issuer: issuer, Audience: audience},
		keyfunc)
	return &testServer{echo: e, key: key}
}

func newDatabaseTestServer(t *testing.T) *testServer {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}

	ctx := context.Background()
	store, err := datastore.NewService(url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { store.DB.Close() })
	if err := store.RunMigrations(ctx, migrations.Migrations); err != nil {
		t.Fatal(err)
	}
	if _, err := store.DB.ExecContext(ctx, "TRUNCATE notes CASCADE"); err != nil {
		t.Fatal(err)
	}
	return newTestServer(t, notes.NewStore(store.DB))
}

func (s *testServer) token(t *testing.T, userID string) string {
	t.Helper()
	token, err := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.MapClaims{
		"sub": userID,
		"iss": issuer,
		"aud": audience,
		"exp": time.Now().Add(time.Hour).Unix(),
	}).SignedString(s.key)
	if err != nil {
		t.Fatal(err)
	}
	return token
}

func (s *testServer) do(t *testing.T, method string, path string, token string, body any, response any) *httptest.ResponseRecorder {
	t.Helper()
	var reader bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&reader).Encode(body); err != nil {
			t.Fatal(err)
		}
	}

	req := httptest.NewRequest(method, path, &reader)
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	if token != "" {
		req.Header.Set(echo.HeaderAuthorization, "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	s.echo.ServeHTTP(rec, req)

	if response != nil && rec.Code == http.StatusOK {
		if err := json.Unmarshal(rec.Body.Bytes(), response); err != nil {
			t.Fatalf("decode %s %s response %q: %v", method, path, rec.Body.String(), err)
		}
	}
	return rec
}

func noteInput(id string, title string) map[string]any {
	return map[string]any{
		"id":      id,
		"title":   title,
		"body":    "ciphertext",
		"body_iv": "iv",
		"date":    "2024-12-17T00:00:00.000Z",
	}
}

func TestCORS(t *testing.T) {
	s := newTestServer(t, nil)

	t.Run("accepts authorized browser preflights for sync requests", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodOptions, "/notes", nil)
		req.Header.Set(echo.HeaderOrigin, allowedOrigin)
		req.Header.Set(echo.HeaderAccessControlRequestMethod, http.MethodPut)
		req.Header.Set(echo.HeaderAccessControlRequestHeaders, "authorization,content-type")
		rec := httptest.NewRecorder()
		s.echo.ServeHTTP(rec, req)

		if rec.Code != http.StatusNoContent {
			t.Fatalf("status = %d, want 204", rec.Code)
		}
		if got := rec.Header().Get(echo.HeaderAccessControlAllowOrigin); got != allowedOrigin {
			t.Fatalf("allow origin = %q", got)
		}
		if got := rec.Header().Get(echo.HeaderAccessControlAllowMethods); !bytes.Contains([]byte(got), []byte("PUT")) {
			t.Fatalf("allow methods = %q", got)
		}
		if got := rec.Header().Get(echo.HeaderAccessControlAllowHeaders); !bytes.Contains([]byte(got), []byte("Authorization")) {
			t.Fatalf("allow headers = %q", got)
		}
	})

	t.Run("includes CORS headers on actual responses", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/health", nil)
		req.Header.Set(echo.HeaderOrigin, allowedOrigin)
		rec := httptest.NewRecorder()
		s.echo.ServeHTTP(rec, req)

		if got := rec.Header().Get(echo.HeaderAccessControlAllowOrigin); got != allowedOrigin {
			t.Fatalf("allow origin = %q", got)
		}
		if body := rec.Body.String(); body != "{\"status\":\"ok\"}\n" {
			t.Fatalf("body = %q", body)
		}
	})

	t.Run("does not grant access to unconfigured origins", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/health", nil)
		req.Header.Set(echo.HeaderOrigin, "https://untrusted.invalid")
		rec := httptest.NewRecorder()
		s.echo.ServeHTTP(rec, req)

		if got := rec.Header().Get(echo.HeaderAccessControlAllowOrigin); got != "" {
			t.Fatalf("allow origin = %q, want none", got)
		}
	})
}

func TestRequiresValidToken(t *testing.T) {
	s := newTestServer(t, nil)
	other := newTestServer(t, nil)

	for name, token := range map[string]string{
		"missing":     "",
		"wrong key":   other.token(t, userA),
		"not a token": "garbage",
	} {
		t.Run(name, func(t *testing.T) {
			rec := s.do(t, http.MethodGet, "/notes", token, nil, nil)
			if rec.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want 401", rec.Code)
			}
		})
	}
}

func TestValidation(t *testing.T) {
	s := newTestServer(t, nil)
	token := s.token(t, userA)

	missingBody := noteInput(noteID, "Note")
	delete(missingBody, "body")
	badDate := noteInput(noteID, "Note")
	badDate["date"] = "yesterday"

	cases := []struct {
		name   string
		method string
		path   string
		body   any
	}{
		{"malformed uuids when deleting notes", http.MethodDelete, "/notes", map[string]any{"ids": []string{"not-a-uuid"}}},
		{"malformed note id in path", http.MethodPut, "/notes/not-a-uuid", map[string]any{}},
		{"empty title", http.MethodPut, "/note", noteInput(noteID, "")},
		{"missing body", http.MethodPut, "/note", missingBody},
		{"invalid date", http.MethodPost, "/notes/bulk", []any{badDate}},
		{"invalid version", http.MethodPut, "/notes/" + noteID, map[string]any{"version": 0}},
		{"invalid expected version", http.MethodPut, "/notes/" + noteID, map[string]any{"expected_version": 0}},
		{"missing file path", http.MethodPut, "/notes/" + noteID + "/file", map[string]any{"title": "Root note"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := s.do(t, tc.method, tc.path, token, tc.body, nil)
			if rec.Code != http.StatusUnprocessableEntity {
				t.Fatalf("status = %d, want 422 (%s)", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestParseAndFormatDates(t *testing.T) {
	for _, value := range []string{"2024-12-17T00:00:00.000Z", "2024-12-17T01:00:00+01:00", "2024-12-17T00:00:00", "2024-12-17"} {
		date, err := parseDate(value)
		if err != nil {
			t.Fatalf("parseDate(%q): %v", value, err)
		}
		if got := formatTime(date); got != "2024-12-17T00:00:00.000Z" {
			t.Fatalf("formatTime(parseDate(%q)) = %q", value, got)
		}
	}
}

func TestNotesLifecycle(t *testing.T) {
	s := newDatabaseTestServer(t)
	tokenA := s.token(t, userA)
	tokenB := s.token(t, userB)
	secondID := "00000000-0000-4000-8000-000000000002"

	var upserted []NoteResponse
	rec := s.do(t, http.MethodPost, "/notes/bulk", tokenA, []any{noteInput(noteID, "First"), noteInput(secondID, "Second")}, &upserted)
	if rec.Code != http.StatusOK || len(upserted) != 2 {
		t.Fatalf("bulk upsert: %d %s", rec.Code, rec.Body.String())
	}
	if upserted[0].UserID != userA || upserted[0].Date != "2024-12-17T00:00:00.000Z" || upserted[0].Version != 1 || upserted[0].Archived {
		t.Fatalf("unexpected upserted note %+v", upserted[0])
	}

	var file NoteFileResponse
	rec = s.do(t, http.MethodPut, "/notes/"+noteID+"/file", tokenA, map[string]any{"title": "Root note", "path": ""}, &file)
	if rec.Code != http.StatusOK || file.NoteID != noteID || file.Path != "" {
		t.Fatalf("upsert file: %d %s", rec.Code, rec.Body.String())
	}

	var listed []NoteResponse
	s.do(t, http.MethodGet, "/notes", tokenA, nil, &listed)
	if len(listed) != 2 {
		t.Fatalf("listed %d notes, want 2", len(listed))
	}
	for _, note := range listed {
		if note.ID == noteID && (note.File == nil || note.File.Title != "Root note") {
			t.Fatalf("note file not listed: %+v", note)
		}
	}

	var updated NoteResponse
	rec = s.do(t, http.MethodPut, "/notes/"+noteID, tokenA, map[string]any{"title": "Renamed", "version": 2}, &updated)
	if rec.Code != http.StatusOK || updated.Title != "Renamed" || updated.Version != 2 || updated.Body != "ciphertext" {
		t.Fatalf("partial update: %d %s", rec.Code, rec.Body.String())
	}

	t.Run("other users cannot read or change the notes", func(t *testing.T) {
		var listedB []NoteResponse
		s.do(t, http.MethodGet, "/notes", tokenB, nil, &listedB)
		if len(listedB) != 0 {
			t.Fatalf("user B sees %d notes", len(listedB))
		}
		if rec := s.do(t, http.MethodPut, "/note", tokenB, noteInput(noteID, "Hijacked"), nil); rec.Code != http.StatusNotFound {
			t.Fatalf("upsert of foreign note: %d %s", rec.Code, rec.Body.String())
		}
		if rec := s.do(t, http.MethodPut, "/notes/"+noteID, tokenB, map[string]any{"title": "Hijacked"}, nil); rec.Code != http.StatusNotFound {
			t.Fatalf("update of foreign note: %d", rec.Code)
		}
		if rec := s.do(t, http.MethodPut, "/notes/"+noteID+"/file", tokenB, map[string]any{"title": "x", "path": "x"}, nil); rec.Code != http.StatusNotFound {
			t.Fatalf("file of foreign note: %d", rec.Code)
		}
		var deleted []DeletedNoteResponse
		s.do(t, http.MethodDelete, "/notes", tokenB, map[string]any{"ids": []string{noteID}}, &deleted)
		if len(deleted) != 0 {
			t.Fatalf("user B deleted %v", deleted)
		}
		var note NoteResponse
		s.do(t, http.MethodPut, "/notes/"+noteID, tokenA, map[string]any{}, &note)
		if note.Title != "Renamed" {
			t.Fatalf("note was changed by user B: %+v", note)
		}
	})

	var archived NoteResponse
	rec = s.do(t, http.MethodPatch, "/notes/"+secondID+"/archive", tokenA, map[string]any{}, &archived)
	if rec.Code != http.StatusOK || !archived.Archived {
		t.Fatalf("archive: %d %s", rec.Code, rec.Body.String())
	}

	var ids []NoteIDResponse
	s.do(t, http.MethodGet, "/notes/ids", tokenA, nil, &ids)
	if len(ids) != 1 || ids[0].ID != noteID || ids[0].Title != "Renamed" {
		t.Fatalf("ids = %+v", ids)
	}

	var archivedIDs []DeletedNoteResponse
	s.do(t, http.MethodPost, "/notes/archive", tokenA, map[string]any{"ids": []string{noteID}}, &archivedIDs)
	if len(archivedIDs) != 1 {
		t.Fatalf("archived ids = %+v", archivedIDs)
	}

	var deleted []DeletedNoteResponse
	s.do(t, http.MethodDelete, "/notes", tokenA, map[string]any{"ids": []string{noteID, secondID}}, &deleted)
	if len(deleted) != 2 {
		t.Fatalf("deleted = %+v", deleted)
	}
	if rec := s.do(t, http.MethodPut, "/notes/"+noteID, tokenA, map[string]any{}, nil); rec.Code != http.StatusNotFound {
		t.Fatalf("deleted note still updatable: %d", rec.Code)
	}
}

func TestExpectedVersion(t *testing.T) {
	s := newDatabaseTestServer(t)
	tokenA := s.token(t, userA)
	tokenB := s.token(t, userB)
	path := "/notes/" + noteID
	if rec := s.do(t, http.MethodPut, "/note", tokenA, noteInput(noteID, "First"), nil); rec.Code != http.StatusOK {
		t.Fatalf("create: %d %s", rec.Code, rec.Body.String())
	}

	var updated NoteResponse
	rec := s.do(t, http.MethodPut, path, tokenA, map[string]any{"title": "Second", "expected_version": 1, "version": 40}, &updated)
	if rec.Code != http.StatusOK || updated.Version != 2 || updated.Title != "Second" {
		t.Fatalf("matching version: %d %s", rec.Code, rec.Body.String())
	}

	if rec := s.do(t, http.MethodPut, path, tokenA, map[string]any{"title": "Stale", "expected_version": 1}, nil); rec.Code != http.StatusConflict {
		t.Fatalf("stale version: %d %s", rec.Code, rec.Body.String())
	}
	if rec := s.do(t, http.MethodPut, path, tokenB, map[string]any{"title": "Stale", "expected_version": 1}, nil); rec.Code != http.StatusNotFound {
		t.Fatalf("foreign note: %d %s", rec.Code, rec.Body.String())
	}
	var unchanged NoteResponse
	s.do(t, http.MethodPut, path, tokenA, map[string]any{}, &unchanged)
	if unchanged.Title != "Second" || unchanged.Version != 2 {
		t.Fatalf("rejected update changed the note: %+v", unchanged)
	}

	t.Run("only one of several simultaneous updates succeeds", func(t *testing.T) {
		codes := make([]int, 8)
		var wg sync.WaitGroup
		for i := range codes {
			wg.Go(func() {
				codes[i] = s.do(t, http.MethodPut, path, tokenA, map[string]any{"title": "Race", "expected_version": 2}, nil).Code
			})
		}
		wg.Wait()

		counts := map[int]int{}
		for _, code := range codes {
			counts[code]++
		}
		if counts[http.StatusOK] != 1 || counts[http.StatusConflict] != len(codes)-1 {
			t.Fatalf("status counts = %v", counts)
		}
	})
}
