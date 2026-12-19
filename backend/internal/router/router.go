// Package router mounts independent domain handlers under their public prefixes.
package router

import (
	"encoding/json"
	"net/http"
)

func New(auth, notes, transcribe http.Handler) http.Handler {
	mux := http.NewServeMux()
	// Public discovery works even when the transcription module is disabled.
	mux.HandleFunc("GET /transcribe/capabilities", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		json.NewEncoder(w).Encode(map[string]bool{"transcription": transcribe != nil})
	})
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
