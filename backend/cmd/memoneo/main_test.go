package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"
	_ "github.com/nihiluis/memoneo/backend/internal/auth/docs"
	_ "github.com/nihiluis/memoneo/backend/internal/notes/docs"
	echoSwagger "github.com/swaggo/echo-swagger"
)

func TestBothSwaggerDocuments(t *testing.T) {
	for _, name := range []string{"auth", "api"} {
		t.Run(name, func(t *testing.T) {
			e := echo.New()
			e.GET("/swagger/*", echoSwagger.EchoWrapHandlerV3(echoSwagger.InstanceName(name)))
			response := httptest.NewRecorder()
			e.ServeHTTP(response, httptest.NewRequest("GET", "/swagger/doc.json", nil))
			if response.Code != 200 {
				t.Fatalf("status %d: %s", response.Code, response.Body.String())
			}
		})
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestHealthcheck(t *testing.T) {
	original := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = original })
	for _, code := range []int{200, 503} {
		http.DefaultTransport = roundTripFunc(func(r *http.Request) (*http.Response, error) {
			if r.URL.String() != "http://127.0.0.1:8080/health" {
				t.Errorf("unexpected health URL: %s", r.URL)
			}
			return &http.Response{StatusCode: code, Body: io.NopCloser(strings.NewReader("")), Header: make(http.Header)}, nil
		})
		err := healthcheck("8080")
		if (err == nil) != (code == 200) {
			t.Fatalf("status %d: err %v", code, err)
		}
	}
}
