/*
 * MIT License
 *
 * Copyright (c) 2025 linux.do
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

package oauth

import (
	"errors"
	"net/http"

	"github.com/gin-contrib/sessions"
	"github.com/gin-gonic/gin"
	"github.com/linux-do/cdk/internal/db"
	"github.com/linux-do/cdk/internal/otel_trace"
	"gorm.io/gorm"
)

type loginRequiredAuditLog struct {
	UserID     uint64 `json:"user_id"`
	Username   string `json:"username"`
	ClientIP   string `json:"client_ip"`
	Method     string `json:"method"`
	Path       string `json:"path"`
	RequestURI string `json:"request_uri"`
	UserAgent  string `json:"user_agent"`
	Referer    string `json:"referer"`
}

func LoginRequired() gin.HandlerFunc {
	return func(c *gin.Context) {
		// init trace
		ctx, span := otel_trace.Start(c.Request.Context(), "LoginRequired")
		defer span.End()

		// load user
		userId := GetUserIDFromSession(sessions.Default(c))
		if userId <= 0 {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error_msg": UnAuthorized, "data": nil})
			return
		}

		// load user from db to make sure is active
		var user User
		tx := db.DB(ctx).Where("id = ? AND is_active = ?", userId, true).First(&user)
		if tx.Error != nil {
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error_msg": tx.Error.Error(), "data": nil})
			return
		}

		if authorizeUser(ctx, c, &user) {
			c.Next()
		}
	}
}

// VerifyMapp 校验平台 JWT，并将已验签的社区用户 ID 放入上下文。
func VerifyMapp() gin.HandlerFunc {
	var keys mappKeyCache
	return func(c *gin.Context) {
		userID, ok := verifyMappRequest(c.Request, &keys)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error_msg": UnAuthorized, "data": nil})
			return
		}
		c.Set(mappUserIDKey, userID)
		c.Next()
	}
}

// MappUserRequired 信任验签中间件提供的 ID
func MappUserRequired() gin.HandlerFunc {
	return func(c *gin.Context) {
		ctx := c.Request.Context()
		userID := c.MustGet(mappUserIDKey).(uint64)
		user := new(User)
		err := user.Exact(db.DB(ctx), userID)
		status, message := http.StatusInternalServerError, mappUserLoadFailed
		if errors.Is(err, gorm.ErrRecordNotFound) {
			var profile OAuthUserInfo
			profile, err = mappLoginProfile(ctx, userID, c.Query("username"))
			if err == nil {
				user, err = saveLoginUser(ctx, profile)
			} else {
				status, message = http.StatusBadGateway, err.Error()
				switch message {
				case mappUsernameRequired:
					status = http.StatusBadRequest
				case mappProfileMismatch:
					status = http.StatusForbidden
				}
			}
		} else if err == nil {
			if err = user.CheckActive(); err != nil {
				status, message = http.StatusForbidden, err.Error()
			}
		}

		if err != nil {
			c.AbortWithStatusJSON(status, gin.H{"error_msg": message, "data": nil})
			return
		}
		if authorizeUser(ctx, c, user) {
			c.Next()
		}
	}
}
