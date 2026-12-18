package utils

import (
	authmodels "github.com/nihiluis/memoneo/backend/internal/auth/models"
	"github.com/nihiluis/memoneo/backend/internal/auth/services/auth"
)

// MergeUser merges all fields of an auth.User and a models.User struct to an authmodels.FullUser one.
func MergeUser(authUser *auth.User) *authmodels.FullUser {
	return &authmodels.FullUser{
		ID:        authUser.ID,
		AuthID:    authUser.ID,
		FirstName: authUser.FirstName,
		LastName:  authUser.LastName,
		Mail:      authUser.Mail,
	}
}
