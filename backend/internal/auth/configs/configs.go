package configs

import (
	"os"
	"strings"
	"time"

	"github.com/nihiluis/memoneo/backend/internal/auth/api"
	"github.com/nihiluis/memoneo/backend/internal/auth/datastore"
	"github.com/nihiluis/memoneo/backend/internal/auth/server"
	"github.com/nihiluis/memoneo/backend/internal/auth/services/auth"
)

// Configs struct handles all dependencies required for handling configurations
type Configs struct {
}

// HTTP returns the configuration required for HTTP package
func (cfg *Configs) HTTP() *server.Config {
	allowOrigins := []string{"http://localhost:3000", "http://localhost:3001", "http://localhost:3333"}

	allowOrigins = append(allowOrigins, strings.Split(os.Getenv("ALLOW_ORIGINS"), "|")...)

	return &server.Config{
		Port:         os.Getenv("PORT"),
		AllowOrigins: allowOrigins,
	}
}

// API returns API configuration
func (cfg *Configs) API() *api.Config {
	return &api.Config{
		UserIDContextKey: "dataUserID",
	}
}

// Auth returns the configuration for the general auth package.
func (cfg *Configs) Auth() *auth.Config {
	kid := os.Getenv("AUTH_JWT_KID")
	if kid == "" {
		kid = os.Getenv("AUTH_KID")
	}
	if kid == "" {
		kid = "memoneo-auth"
	}

	ttl, err := time.ParseDuration(envWithDefault("AUTH_TOKEN_TTL", "72h"))
	if err != nil || ttl < time.Minute {
		panic("AUTH_TOKEN_TTL must be a duration of at least 1m (for example 72h)")
	}
	return &auth.Config{
		TokenTTL:                 ttl,
		JWTSigningKey:            os.Getenv("AUTH_JWT_SIGNING_KEY"),
		Kid:                      kid,
		Issuer:                   envWithDefault("AUTH_JWT_ISSUER", "memoneo-auth"),
		Audience:                 envWithDefault("AUTH_JWT_AUDIENCE", "memoneo"),
		AuthCookieDomain:         os.Getenv("AUTH_COOKIE_DOMAIN"),
		AllowGeneratedSigningKey: os.Getenv("AUTH_ALLOW_EPHEMERAL_JWT_SIGNING_KEY") == "true",
	}
}

// Datastore returns datastore configuration
func (cfg *Configs) Datastore() *datastore.Config {
	return &datastore.Config{
		Host:   os.Getenv("DB_HOST"),
		Port:   os.Getenv("DB_PORT"),
		Driver: "postgres",

		StoreName: os.Getenv("DB_STORE"), // archstack
		Username:  os.Getenv("DB_USER"),
		Password:  os.Getenv("DB_PASSWORD"),

		SSLMode: os.Getenv("DB_SSL_MODE"),
	}
}

// NewService returns an instance of Config with all the required dependencies initialized
func NewService() *Configs {
	return &Configs{}
}

func envWithDefault(key string, fallback string) string {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}
	return value
}
