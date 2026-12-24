// Package router mounts independent domain handlers under their public prefixes.
package router

import "net/http"

func New(auth, notes http.Handler) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("/auth/", http.StripPrefix("/auth", auth))
	mux.Handle("/api/", http.StripPrefix("/api", notes))
	// Forward the existing notes health endpoint after all modules have initialized.
	mux.Handle("GET /health", notes)
	return mux
}
