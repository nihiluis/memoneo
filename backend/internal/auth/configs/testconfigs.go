package configs

import "github.com/nihiluis/memoneo/backend/internal/auth/services/auth"

type TestConfigs struct{}

func (cfg *TestConfigs) Auth() (*auth.Config, error) {
	return &auth.Config{
		JWTSigningKey:            "",
		Kid:                      "test",
		Issuer:                   "memoneo-auth-test",
		Audience:                 "memoneo-test",
		AuthCookieDomain:         "",
		AllowGeneratedSigningKey: true,
	}, nil
}
