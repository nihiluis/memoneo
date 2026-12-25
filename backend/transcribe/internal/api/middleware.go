package api

import (
	"net/http"
	"strings"

	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
	"github.com/nihiluis/memoneo/backend/transcribe/internal/logger"
)

const userIDKey = "userID"

// jwtAuth verifies tokens issued by the auth service and stores the subject as the user id.
func jwtAuth(keyfunc jwt.Keyfunc, issuer string, audience string, logger *logger.Logger) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			tokenString, ok := strings.CutPrefix(c.Request().Header.Get("Authorization"), "Bearer ")
			if !ok || tokenString == "" {
				return c.JSON(http.StatusUnauthorized, echo.Map{"message": "token is invalid"})
			}

			token, err := jwt.Parse(tokenString, keyfunc,
				jwt.WithValidMethods([]string{jwt.SigningMethodRS256.Alg()}),
				jwt.WithIssuer(issuer),
				jwt.WithAudience(audience),
				jwt.WithExpirationRequired())
			if err != nil {
				logger.Zap.Debugw("Unable to verify token", "errMessage", err.Error())
				return c.JSON(http.StatusUnauthorized, echo.Map{"message": "token is invalid"})
			}

			userID, err := token.Claims.GetSubject()
			if err != nil || userID == "" {
				return c.JSON(http.StatusUnauthorized, echo.Map{"message": "token is invalid"})
			}

			c.Set(userIDKey, userID)
			return next(c)
		}
	}
}
