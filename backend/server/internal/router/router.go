// Package router mounts independent domain handlers under their public prefixes.
package router

import "net/http"

func New(auth, notes, transcribe http.Handler) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("/auth/", http.StripPrefix("/auth", auth))
	mux.Handle("/api/", http.StripPrefix("/api", notes))
	if transcribe != nil {
		mux.Handle("/transcribe/", http.StripPrefix("/transcribe", transcribe))
	} else {
		mux.HandleFunc("/transcribe/", func(w http.ResponseWriter, r *http.Request) {
			http.Error(w, "transcription is disabled", http.StatusServiceUnavailable)
		})
	}
	// Forward the existing notes health endpoint after all modules have initialized.
	mux.Handle("GET /health", notes)
	return mux
}
