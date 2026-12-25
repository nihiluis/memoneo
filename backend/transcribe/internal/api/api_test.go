package api

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/json"
	"errors"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/configs"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/jobs"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/logger"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/store"
)

const (
	issuer   = "memoneo-auth"
	audience = "memoneo"
	jobID    = "4a622bee-fbf3-43fb-af61-7f4d535db5a7"
)

type fakeDecoder struct{ err error }

func (d fakeDecoder) Decode(context.Context, string) ([]float32, error) {
	return make([]float32, 16000), d.err
}

type fakeTranscriber struct{}

func (fakeTranscriber) Transcribe([]float32) (string, error) {
	return "hello world", nil
}

type testServer struct {
	echo *echo.Echo
	key  *rsa.PrivateKey
}

func newTestServer(t *testing.T, decoder jobs.Decoder) *testServer {
	t.Helper()
	dir := t.TempDir()
	log := logger.NewService()

	db, err := store.Open(filepath.Join(dir, "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })

	runner, err := jobs.NewRunner(db, fakeTranscriber{}, decoder, log, dir, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	go runner.Run(ctx)

	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	keyfunc := func(*jwt.Token) (any, error) { return &key.PublicKey, nil }

	e := echo.New()
	NewService(db, runner, log).AddHandlers(e,
		&configs.HTTP{MaxUploadMB: 1},
		&configs.Auth{Issuer: issuer, Audience: audience},
		keyfunc)
	return &testServer{echo: e, key: key}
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

func (s *testServer) do(t *testing.T, method string, path string, token string, withFile bool) (int, transcriptionResponse) {
	t.Helper()
	var body bytes.Buffer
	contentType := ""
	if withFile {
		form := multipart.NewWriter(&body)
		part, _ := form.CreateFormFile("file", "recording.webm")
		part.Write([]byte("audio"))
		form.Close()
		contentType = form.FormDataContentType()
	}

	req := httptest.NewRequest(method, path, &body)
	if contentType != "" {
		req.Header.Set(echo.HeaderContentType, contentType)
	}
	if token != "" {
		req.Header.Set(echo.HeaderAuthorization, "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	s.echo.ServeHTTP(rec, req)

	var res transcriptionResponse
	json.Unmarshal(rec.Body.Bytes(), &res)
	return rec.Code, res
}

func (s *testServer) waitForStatus(t *testing.T, id string, token string, status string) transcriptionResponse {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		_, res := s.do(t, http.MethodGet, "/transcribe/"+id, token, false)
		if res.Status == status {
			return res
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("job %s never reached %s", id, status)
	return transcriptionResponse{}
}

func TestQueueAndPollTranscription(t *testing.T) {
	s := newTestServer(t, fakeDecoder{})
	token := s.token(t, "user-1")

	code, queued := s.do(t, http.MethodPost, "/transcribe/", token, true)
	if code != http.StatusOK || queued.Status != store.StatusQueued || queued.ID == "" {
		t.Fatalf("unexpected queue response %d %+v", code, queued)
	}

	done := s.waitForStatus(t, queued.ID, token, store.StatusCompleted)
	if done.Text != "hello world" {
		t.Fatalf("unexpected text %q", done.Text)
	}

	// Re-posting a finished job returns it instead of transcribing again.
	code, again := s.do(t, http.MethodPost, "/transcribe/"+queued.ID, token, true)
	if code != http.StatusOK || again.Status != store.StatusCompleted {
		t.Fatalf("unexpected repost response %d %+v", code, again)
	}
}

func TestQueueWithClientID(t *testing.T) {
	s := newTestServer(t, fakeDecoder{})
	token := s.token(t, "user-1")

	code, queued := s.do(t, http.MethodPost, "/transcribe/"+jobID, token, true)
	if code != http.StatusOK || queued.ID != jobID {
		t.Fatalf("unexpected response %d %+v", code, queued)
	}
	s.waitForStatus(t, jobID, token, store.StatusCompleted)

	if code, _ := s.do(t, http.MethodPost, "/transcribe/not-a-uuid", token, true); code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid id, got %d", code)
	}
}

func TestFailedJobCanBeRetried(t *testing.T) {
	s := newTestServer(t, fakeDecoder{err: errors.New("broken audio")})
	token := s.token(t, "user-1")

	s.do(t, http.MethodPost, "/transcribe/"+jobID, token, true)
	s.waitForStatus(t, jobID, token, store.StatusFailed)

	code, retried := s.do(t, http.MethodPost, "/transcribe/"+jobID, token, true)
	if code != http.StatusOK || retried.Status != store.StatusQueued {
		t.Fatalf("expected failed job to be queued again, got %d %+v", code, retried)
	}
}

func TestJobsAreScopedToTheirUser(t *testing.T) {
	s := newTestServer(t, fakeDecoder{})
	owner := s.token(t, "user-1")
	other := s.token(t, "user-2")

	s.do(t, http.MethodPost, "/transcribe/"+jobID, owner, true)
	s.waitForStatus(t, jobID, owner, store.StatusCompleted)

	if code, _ := s.do(t, http.MethodGet, "/transcribe/"+jobID, other, false); code != http.StatusNotFound {
		t.Fatalf("expected 404 for another user's job, got %d", code)
	}
	if code, _ := s.do(t, http.MethodPost, "/transcribe/"+jobID, other, true); code != http.StatusNotFound {
		t.Fatalf("expected 404 when posting to another user's job, got %d", code)
	}
}

func TestRejectsMissingOrInvalidToken(t *testing.T) {
	s := newTestServer(t, fakeDecoder{})

	if code, _ := s.do(t, http.MethodPost, "/transcribe/", "", true); code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without token, got %d", code)
	}

	otherKey, _ := rsa.GenerateKey(rand.Reader, 2048)
	forged, _ := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.MapClaims{
		"sub": "user-1", "iss": issuer, "aud": audience, "exp": time.Now().Add(time.Hour).Unix(),
	}).SignedString(otherKey)
	if code, _ := s.do(t, http.MethodGet, "/transcribe/"+jobID, forged, false); code != http.StatusUnauthorized {
		t.Fatalf("expected 401 with forged token, got %d", code)
	}
}

func TestRequiresFile(t *testing.T) {
	s := newTestServer(t, fakeDecoder{})
	if code, _ := s.do(t, http.MethodPost, "/transcribe/", s.token(t, "user-1"), false); code != http.StatusBadRequest {
		t.Fatalf("expected 400 without file, got %d", code)
	}
}

func TestCapabilitiesArePublic(t *testing.T) {
	s := newTestServer(t, fakeDecoder{})
	rec := httptest.NewRecorder()
	s.echo.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/transcribe/capabilities", nil))

	var capabilities struct {
		Transcription bool `json:"transcription"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &capabilities); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK || !capabilities.Transcription {
		t.Fatalf("unexpected response %d %s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get(echo.HeaderCacheControl) != "no-store" {
		t.Fatal("capabilities must not be cached")
	}
}
