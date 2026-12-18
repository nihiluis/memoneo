package configs

import (
	"fmt"
	"os"
	"strings"
)

type HTTP struct {
	Port         string
	AllowOrigins []string
}

type Auth struct {
	JWKSURL  string
	Issuer   string
	Audience string
}

type Datastore struct {
	URL string
}

func LoadHTTP() *HTTP {
	var allowOrigins []string
	for _, origin := range strings.Split(envWithDefault("ALLOW_ORIGINS", "http://localhost:8081|http://localhost:8080"), "|") {
		if origin = strings.TrimSpace(origin); origin != "" {
			allowOrigins = append(allowOrigins, origin)
		}
	}

	return &HTTP{
		Port:         envWithDefault("PORT", "8073"),
		AllowOrigins: allowOrigins,
	}
}

func LoadAuth() *Auth {
	authAPIURL := strings.TrimRight(envWithDefault("AUTH_API_URL", "http://localhost:8089"), "/")
	return &Auth{
		JWKSURL:  envWithDefault("AUTH_JWKS_URL", authAPIURL+"/.well-known/jwks.json"),
		Issuer:   envWithDefault("AUTH_JWT_ISSUER", "memoneo-auth"),
		Audience: envWithDefault("AUTH_JWT_AUDIENCE", "memoneo"),
	}
}

// LoadDatastore prefers DATABASE_URL and otherwise builds a URL from the DB_* variables.
func LoadDatastore() *Datastore {
	if url := strings.TrimSpace(os.Getenv("DATABASE_URL")); url != "" {
		return &Datastore{URL: url}
	}

	return &Datastore{URL: fmt.Sprintf(
		"postgres://%s:%s@%s:%s/%s?sslmode=%s",
		envWithDefault("DB_USER", "postgres"),
		envWithDefault("DB_PASSWORD", "postgres"),
		envWithDefault("DB_HOST", "localhost"),
		envWithDefault("DB_PORT", "5432"),
		envWithDefault("DB_STORE", "postgres"),
		envWithDefault("DB_SSL_MODE", "disable"),
	)}
}

func envWithDefault(key string, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
