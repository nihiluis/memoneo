package configs

import (
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/nihiluis/memoneo/backend/transcribe/internal/asr"
)

type HTTP struct {
	Port         string
	AllowOrigins []string
	MaxUploadMB  int
}

type Auth struct {
	JWKSURL  string
	Issuer   string
	Audience string
}

type Jobs struct {
	DataDir         string
	MaxAudioSeconds int
	// Finished jobs (and their transcripts) are deleted after this long.
	ResultTTL time.Duration
}

func LoadHTTP() *HTTP {
	allowOrigins := []string{"http://localhost:8080", "http://localhost:8081"}
	for _, origin := range strings.Split(os.Getenv("ALLOW_ORIGINS"), "|") {
		if origin != "" {
			allowOrigins = append(allowOrigins, origin)
		}
	}

	return &HTTP{
		Port:         envWithDefault("PORT", "8075"),
		AllowOrigins: allowOrigins,
		MaxUploadMB:  intEnv("MAX_UPLOAD_MB", 50),
	}
}

func LoadAuth() *Auth {
	authAPIURL := strings.TrimRight(envWithDefault("AUTH_API_URL", "http://localhost:8080/auth"), "/")
	return &Auth{
		JWKSURL:  envWithDefault("AUTH_JWKS_URL", authAPIURL+"/.well-known/jwks.json"),
		Issuer:   envWithDefault("AUTH_JWT_ISSUER", "memoneo-auth"),
		Audience: envWithDefault("AUTH_JWT_AUDIENCE", "memoneo"),
	}
}

func LoadJobs() *Jobs {
	ttl, err := time.ParseDuration(envWithDefault("RESULT_TTL", "24h"))
	if err != nil || ttl < time.Minute {
		panic("RESULT_TTL must be a duration of at least 1m (for example 24h)")
	}
	return &Jobs{
		DataDir:         envWithDefault("DATA_DIR", "data"),
		MaxAudioSeconds: intEnv("MAX_AUDIO_SECONDS", 30*60),
		ResultTTL:       ttl,
	}
}

func LoadASR() *asr.Config {
	return &asr.Config{
		ModelType:  envWithDefault("ASR_MODEL_TYPE", "nemo_transducer"),
		ModelDir:   envWithDefault("ASR_MODEL_DIR", "models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"),
		VADModel:   envWithDefault("ASR_VAD_MODEL", "models/silero_vad.onnx"),
		Language:   os.Getenv("ASR_LANGUAGE"),
		NumThreads: intEnv("ASR_NUM_THREADS", 4),
		Provider:   envWithDefault("ASR_PROVIDER", "cpu"),
	}
}

func envWithDefault(key string, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func intEnv(key string, fallback int) int {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil || parsed <= 0 {
		panic(key + " must be a positive integer")
	}
	return parsed
}
