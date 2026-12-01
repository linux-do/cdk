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

const (
	UnAuthorized       = "未登录"
	InvalidState       = "非法登录请求"
	BannedAccount      = "账号已被封禁"
	UserNotWhitelisted = "用户不在白名单中"
)

const (
	mappJWTInvalid         = "微应用 JWT 无效"
	mappUsernameRequired   = "首次登录需要社区用户名"
	mappProfileUnavailable = "无法获取社区用户资料"
	mappProfileMismatch    = "社区资料与登录账号不匹配"
	mappTrustLevelInvalid  = "无法获取社区信任等级"
	mappUserLoadFailed     = "读取或创建账号失败"
)
