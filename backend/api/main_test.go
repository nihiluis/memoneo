package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadDotEnvMissingFileIsOptional(t *testing.T) {
	if err := loadDotEnv(filepath.Join(t.TempDir(), ".env")); err != nil {
		t.Fatalf("expected missing .env to be optional, got %v", err)
	}
}

func TestLoadDotEnvLoadsExistingFile(t *testing.T) {
	t.Setenv("MEMONEO_TEST_ENV", "")
	os.Unsetenv("MEMONEO_TEST_ENV")

	envPath := filepath.Join(t.TempDir(), ".env")
	if err := os.WriteFile(envPath, []byte("MEMONEO_TEST_ENV=loaded\n"), 0o600); err != nil {
		t.Fatalf("write env file: %v", err)
	}
	if err := loadDotEnv(envPath); err != nil {
		t.Fatalf("load env file: %v", err)
	}
	if got := os.Getenv("MEMONEO_TEST_ENV"); got != "loaded" {
		t.Fatalf("MEMONEO_TEST_ENV = %q, want loaded", got)
	}
}
