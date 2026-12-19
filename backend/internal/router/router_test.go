package router

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestModuleRouting(t *testing.T) {
	handler := func(module string) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Module", module)
			w.Header().Set("Seen-Method", r.Method)
			w.Header().Set("Seen-Auth", r.Header.Get("Authorization"))
			w.Write([]byte(r.URL.RequestURI()))
		})
	}
	router := New(handler("auth"), handler("notes"), handler("transcribe"))
	for _, tt := range []struct{ path, module, inner string }{
		{"/auth/login?next=notes", "auth", "/login?next=notes"},
		{"/auth/auth", "auth", "/auth"},
		{"/api/notes/a%20b", "notes", "/notes/a%20b"},
		{"/transcribe/jobs", "transcribe", "/jobs"},
		{"/health", "notes", "/health"},
	} {
		t.Run(tt.path, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, tt.path, nil)
			req.Header.Set("Authorization", "Bearer token")
			response := httptest.NewRecorder()
			router.ServeHTTP(response, req)
			if response.Code != 200 || response.Header().Get("Module") != tt.module || response.Body.String() != tt.inner {
				t.Fatalf("got %d %q %q", response.Code, response.Header().Get("Module"), response.Body.String())
			}
			if response.Header().Get("Seen-Auth") != "Bearer token" {
				t.Fatal("authorization lost")
			}
		})
	}
	req := httptest.NewRequest(http.MethodPost, "/auth/login", nil)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, req)
	if response.Header().Get("Seen-Method") != http.MethodPost {
		t.Fatal("method changed")
	}
}

func TestDisabledTranscriptionAndUnknownRoutes(t *testing.T) {
	module := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })
	router := New(module, module, nil)
	for _, tt := range []struct {
		path string
		code int
	}{
		{"/transcribe/jobs", 503}, {"/unknown", 404}, {"/api/", 200},
	} {
		response := httptest.NewRecorder()
		router.ServeHTTP(response, httptest.NewRequest("GET", tt.path, nil))
		if response.Code != tt.code {
			t.Fatalf("%s: got %d, want %d", tt.path, response.Code, tt.code)
		}
	}
}

func TestTranscriptionCapabilities(t *testing.T) {
	module := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { t.Fatal("discovery reached a module handler") })
	for _, enabled := range []bool{false, true} {
		var transcription http.Handler
		if enabled {
			transcription = module
		}
		response := httptest.NewRecorder()
		New(module, module, transcription).ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/transcribe/capabilities", nil))
		var capabilities struct {
			Transcription bool `json:"transcription"`
		}
		if err := json.Unmarshal(response.Body.Bytes(), &capabilities); err != nil {
			t.Fatal(err)
		}
		if response.Code != http.StatusOK || capabilities.Transcription != enabled {
			t.Fatalf("enabled=%t: got %d %s", enabled, response.Code, response.Body.String())
		}
		if response.Header().Get("Access-Control-Allow-Origin") != "*" || response.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("discovery must allow cross-origin requests and avoid stale cached capabilities")
		}
	}
}
