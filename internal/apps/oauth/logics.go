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
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
	"github.com/linux-do/cdk/internal/config"
	"github.com/linux-do/cdk/internal/otel_trace"
	"go.opentelemetry.io/otel/codes"
)

// doOAuth 用网页授权码取得论坛资料并保存 CDK 用户。
func doOAuth(ctx context.Context, code string) (*User, error) {
	// init trace
	ctx, span := otel_trace.Start(ctx, "OAuth")
	defer span.End()

	// get token
	token, err := oauthConf.Exchange(ctx, code)
	if err != nil {
		span.SetStatus(codes.Error, err.Error())
		return nil, err
	}

	// get user info
	client := oauthConf.Client(ctx, token)
	resp, err := client.Get(config.Config.OAuth2.UserEndpoint)
	if err != nil {
		span.SetStatus(codes.Error, err.Error())
		return nil, err
	}
	defer func(body io.ReadCloser) { _ = resp.Body.Close() }(resp.Body)

	// load user info
	responseData, err := io.ReadAll(resp.Body)
	if err != nil {
		span.SetStatus(codes.Error, err.Error())
		return nil, err
	}
	var userInfo OAuthUserInfo
	if err = json.Unmarshal(responseData, &userInfo); err != nil {
		span.SetStatus(codes.Error, err.Error())
		return nil, err
	}
	user, err := saveLoginUser(ctx, userInfo)
	if err != nil {
		span.SetStatus(codes.Error, err.Error())
	}
	return user, err
}

type mappClaims struct {
	jwt.Claims
	AppID     string   `json:"app_id"`
	Scopes    []string `json:"scopes"`
	Method    string   `json:"htm"`
	URL       string   `json:"htu"`
	QueryKeys []string `json:"query_keys"`
}

// verifyMappRequest 用配置的社区公钥验签，再核对令牌是否适用于当前请求。
func verifyMappRequest(r *http.Request, keys *mappKeyCache) (uint64, bool) {
	cfg := config.Config.Mapp
	raw, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	if !ok || len(raw) > mappJWTMaxSize || cfg.AppID == "" {
		return 0, false
	}
	token, err := jwt.ParseSigned(raw, []jose.SignatureAlgorithm{jose.ES256})
	if err != nil {
		return 0, false
	}
	header := token.Headers[0]
	if header.KeyID == "" || header.ExtraHeaders[jose.HeaderKey("typ")] != mappJWTType {
		return 0, false
	}
	// kid 用于在配置社区的公钥中选择验签密钥。
	key, err := keys.get(r.Context(), cfg.Issuer+mappJWKSPath, header.KeyID)
	var claims mappClaims
	if err != nil || token.Claims(key, &claims) != nil {
		return 0, false
	}

	now := time.Now()
	expected := jwt.Expected{Issuer: cfg.Issuer, AnyAudience: jwt.Audience{cfg.PublicOrigin}, Time: now}
	expiresAt := claims.Expiry.Time()
	lifetime := expiresAt.Sub(claims.IssuedAt.Time())
	if claims.IssuedAt == nil || claims.NotBefore == nil || !expiresAt.After(now) ||
		lifetime <= 0 || lifetime > mappJWTMaxLifetime || claims.ValidateWithLeeway(expected, mappJWTLeeway) != nil {
		return 0, false
	}

	// 令牌绑定应用和 HTTP 方法。
	if claims.AppID != cfg.AppID ||
		!slices.Equal(claims.Scopes, []string{mappRequestScope}) ||
		claims.Method != r.Method {
		return 0, false
	}

	// 路径和固定查询参数与签名一致，只有 query_keys 允许的参数可以追加。
	boundPath, fixedQuery, _ := strings.Cut(claims.URL, "?")
	requestPath, rawQuery, _ := strings.Cut(cfg.PublicOrigin+r.RequestURI, "?")
	extraQuery, ok := strings.CutPrefix(rawQuery, fixedQuery)
	fixed, err := url.ParseQuery(fixedQuery)
	if boundPath != requestPath || !ok || err != nil || fixed.Has(mappReservedQueryKey) {
		return 0, false
	}
	if extraQuery != "" {
		if fixedQuery != "" {
			extraQuery, ok = strings.CutPrefix(extraQuery, "&")
		}
		dynamic, err := url.ParseQuery(extraQuery)
		if !ok || err != nil || len(dynamic) == 0 {
			return 0, false
		}
		for name, values := range dynamic {
			if name == mappReservedQueryKey || len(values) != 1 || fixed.Has(name) || !slices.Contains(claims.QueryKeys, name) {
				return 0, false
			}
		}
	}

	// CDK 使用已验签的 sub 作为论坛用户 ID。
	id, err := strconv.ParseUint(claims.Subject, 10, 64)
	if err != nil || strings.HasPrefix(claims.Subject, "0") {
		return 0, false
	}
	return id, true
}

// mappLoginProfile 用 SDK 提供的用户名查找论坛资料，开户身份以已验签的 ID 为准。
func mappLoginProfile(ctx context.Context, userID uint64, username string) (OAuthUserInfo, error) {
	if username == "" {
		return OAuthUserInfo{}, errors.New(mappUsernameRequired)
	}
	profile, err := (&User{Username: username}).GetForumProfile(ctx, config.Config.Mapp.Issuer)
	if err != nil {
		return OAuthUserInfo{}, errors.New(mappProfileUnavailable)
	}
	if profile.ID != userID || profile.Username == "" {
		return OAuthUserInfo{}, errors.New(mappProfileMismatch)
	}
	if profile.TrustLevel < TrustLevelNewUser || profile.TrustLevel > TrustLevelLeader {
		return OAuthUserInfo{}, errors.New(mappTrustLevelInvalid)
	}
	return OAuthUserInfo{
		Id:         profile.ID,
		Username:   profile.Username,
		Name:       profile.Name,
		Active:     true,
		AvatarUrl:  profile.AvatarUrl,
		TrustLevel: profile.TrustLevel,
	}, nil
}
