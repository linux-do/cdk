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

package hcaptcha

import (
	"bytes"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/linux-do/cdk/internal/config"
	"github.com/linux-do/cdk/internal/otel_trace"
	"github.com/linux-do/cdk/internal/utils"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const (
	siteverifyURL   = "https://api.hcaptcha.com/siteverify"
	maxChallengeAge = 120 * time.Second
)

// Verify checks and consumes a captcha_token before the protected action runs.
func Verify(c *gin.Context, notBefore time.Time) bool {
	ctx, span := otel_trace.Start(c.Request.Context(), "hcaptcha.verify")
	defer span.End()

	var payload struct {
		Token string `json:"captcha_token"`
	}
	rawBody, err := io.ReadAll(c.Request.Body)
	c.Request.Body.Close()
	if err != nil || json.Unmarshal(rawBody, &payload) != nil || strings.TrimSpace(payload.Token) == "" {
		return reject(c, span, http.StatusBadRequest, errTokenRequired)
	}

	secret := strings.TrimSpace(config.Config.HCaptcha.SecretKey)
	if secret == "" {
		return reject(c, span, http.StatusServiceUnavailable, errServiceUnavailable)
	}

	form := url.Values{"secret": {secret}, "response": {payload.Token}}
	if ip := c.ClientIP(); net.ParseIP(ip) != nil {
		form.Set("remoteip", ip)
	}
	headers := map[string]string{"Content-Type": "application/x-www-form-urlencoded"}
	// Keep the form body non-replayable so that 307/308 cannot resend the credentials.
	body := io.NopCloser(strings.NewReader(form.Encode()))
	resp, err := utils.Request(ctx, http.MethodPost, siteverifyURL, body, headers, nil)
	if err != nil {
		return reject(c, span, http.StatusServiceUnavailable, errServiceUnavailable)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK || resp.Request.Response != nil {
		return reject(c, span, http.StatusServiceUnavailable, errServiceUnavailable)
	}

	var result struct {
		Success       bool     `json:"success"`
		ChallengeTime string   `json:"challenge_ts"`
		Errors        []string `json:"error-codes"`
	}
	const maxResponseBytes = 64 * 1024
	rawResponse, err := io.ReadAll(io.LimitReader(resp.Body, maxResponseBytes+1))
	if err != nil || len(rawResponse) > maxResponseBytes || json.Unmarshal(rawResponse, &result) != nil {
		return reject(c, span, http.StatusServiceUnavailable, errServiceUnavailable)
	}
	if !result.Success {
		switch {
		case slices.Contains(result.Errors, "expired-input-response"):
			return reject(c, span, http.StatusBadRequest, errTokenExpired)
		case slices.Contains(result.Errors, "already-seen-response"):
			return reject(c, span, http.StatusBadRequest, errTokenAlreadyUsed)
		case slices.Contains(result.Errors, "invalid-input-secret"), slices.Contains(result.Errors, "missing-input-secret"):
			return reject(c, span, http.StatusServiceUnavailable, errServiceUnavailable)
		default:
			return reject(c, span, http.StatusBadRequest, errInvalidToken)
		}
	}

	challengeTime, err := time.Parse(time.RFC3339Nano, result.ChallengeTime)
	if err != nil {
		challengeTime, err = time.Parse("2006-01-02T15:04:05-0700", result.ChallengeTime)
	}
	now := time.Now()
	if err != nil || challengeTime.IsZero() || challengeTime.After(now) {
		return reject(c, span, http.StatusBadRequest, errInvalidChallengeTime)
	}
	switch {
	case challengeTime.Before(notBefore):
		return reject(c, span, http.StatusBadRequest, errChallengeBeforeStart)
	case now.Sub(challengeTime) > maxChallengeAge:
		return reject(c, span, http.StatusBadRequest, errTokenExpired)
	}

	c.Request.Body = io.NopCloser(bytes.NewReader(rawBody))
	return true
}

func reject(c *gin.Context, span trace.Span, status int, message string) bool {
	span.SetStatus(codes.Error, message)
	c.AbortWithStatusJSON(status, gin.H{"error_msg": message, "data": nil})
	return false
}
