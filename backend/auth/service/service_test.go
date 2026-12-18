package service

import (
	"crypto/rand"
	"crypto/rsa"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestInProcessTokenVerification(t *testing.T) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	verify := signingKeyfunc(&key.PublicKey, "current-key")
	for _, tt := range []struct {
		name, kid, issuer, audience string
		expired, valid              bool
	}{
		{"valid", "current-key", "memoneo-auth", "memoneo", false, true},
		{"wrong key id", "old-key", "memoneo-auth", "memoneo", false, false},
		{"missing key id", "", "memoneo-auth", "memoneo", false, false},
		{"wrong issuer", "current-key", "other", "memoneo", false, false},
		{"wrong audience", "current-key", "memoneo-auth", "other", false, false},
		{"expired", "current-key", "memoneo-auth", "memoneo", true, false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			expiry := time.Now().Add(time.Hour)
			if tt.expired {
				expiry = time.Now().Add(-time.Hour)
			}
			token := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.RegisteredClaims{
				Subject: "user", Issuer: tt.issuer, Audience: jwt.ClaimStrings{tt.audience}, ExpiresAt: jwt.NewNumericDate(expiry),
			})
			if tt.kid != "" {
				token.Header["kid"] = tt.kid
			}
			signed, err := token.SignedString(key)
			if err != nil {
				t.Fatal(err)
			}
			_, err = jwt.Parse(signed, verify, jwt.WithValidMethods([]string{"RS256"}), jwt.WithIssuer("memoneo-auth"), jwt.WithAudience("memoneo"), jwt.WithExpirationRequired())
			if (err == nil) != tt.valid {
				t.Fatalf("valid=%t, err=%v", tt.valid, err)
			}
		})
	}
	if _, err := verify(jwt.New(jwt.SigningMethodHS256)); err == nil {
		t.Fatal("accepted HMAC token")
	}
}
