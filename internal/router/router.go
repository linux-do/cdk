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

package router

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"strconv"

	"github.com/gin-contrib/sessions"
	"github.com/gin-contrib/sessions/redis"
	"github.com/gin-gonic/gin"
	_ "github.com/linux-do/cdk/docs"
	"github.com/linux-do/cdk/internal/apps/admin"
	"github.com/linux-do/cdk/internal/apps/dashboard"
	"github.com/linux-do/cdk/internal/apps/health"
	"github.com/linux-do/cdk/internal/apps/oauth"
	"github.com/linux-do/cdk/internal/apps/payment"
	"github.com/linux-do/cdk/internal/apps/project"
	"github.com/linux-do/cdk/internal/config"
	"github.com/linux-do/cdk/internal/otel_trace"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
	"go.opentelemetry.io/contrib/instrumentation/github.com/gin-gonic/gin/otelgin"
)

func Serve() {
	defer otel_trace.Shutdown(context.Background())

	// 运行模式
	if config.Config.App.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	// 初始化路由
	r := gin.New()
	r.Use(gin.Recovery())

	// Session
	sessionStore, err := redis.NewStoreWithDB(
		config.Config.Redis.MinIdleConn,
		"tcp",
		fmt.Sprintf("%s:%d", config.Config.Redis.Host, config.Config.Redis.Port),
		config.Config.Redis.Username,
		config.Config.Redis.Password,
		strconv.Itoa(config.Config.Redis.DB),
		[]byte(config.Config.App.SessionSecret),
	)
	if err != nil {
		log.Fatalf("[API] init session store failed: %v\n", err)
	}
	sessionStore.Options(
		sessions.Options{
			Path:     "/",
			Domain:   config.Config.App.SessionDomain,
			MaxAge:   config.Config.App.SessionAge,
			HttpOnly: config.Config.App.SessionHttpOnly,
			Secure:   config.Config.App.SessionSecure, // 若用 HTTPS 可以设 true
		},
	)
	r.Use(sessions.Sessions(config.Config.App.SessionCookieName, sessionStore))

	// 补充中间件
	r.Use(otelgin.Middleware(config.Config.App.AppName), loggerMiddleware())

	apiGroup := r.Group(config.Config.App.APIPrefix)
	{
		if config.Config.App.Env == "development" {
			// Swagger
			apiGroup.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))
		}

		// API V1
		apiV1Router := apiGroup.Group("/v1")
		{
			// Health
			apiV1Router.GET("/health", health.Health)
			apiV1Router.GET("/ready", health.Ready)

			// OAuth
			apiV1Router.GET("/oauth/login", oauth.GetLoginURL)
			apiV1Router.GET("/oauth/logout", oauth.Logout)
			apiV1Router.POST("/oauth/callback", oauth.Callback)
			apiV1Router.GET("/oauth/user-info", oauth.LoginRequired(), oauth.UserInfo)

			if config.Config.Mapp.Enabled {
				mappRouter := apiV1Router.Group("/mapp", oauth.VerifyMapp(), oauth.MappUserRequired())
				mappRouter.GET("/user-info", oauth.UserInfo)
				mappRouter.GET("/dashboard/stats/all", dashboard.GetAllStats)
				mappRouter.GET("/tags", project.ListTags)
				mappRouter.POST("/projects/mine", project.ListMyProjects)
				mappRouter.POST("/projects", project.ProjectCreateRateLimitMiddleware(), project.CreateProject)
				mappRouter.GET("/projects/received", project.ListReceiveHistory)
				mappRouter.GET("/projects/received/chart", project.ListReceiveHistoryChart)
				mappRouter.GET("/users/payment-config", payment.GetPaymentConfig)
				mappRouter.PUT("/users/payment-config", payment.UpsertPaymentConfig)
				mappRouter.DELETE("/users/payment-config", payment.DeletePaymentConfig)

				// SDK 的端点路径固定，把动态查询参数交给原有的项目处理函数。
				item := mappRouter.Group("/project", func(c *gin.Context) {
					id := c.Query("project_id")
					if id == "" {
						c.AbortWithStatusJSON(http.StatusBadRequest, project.ProjectResponse{ErrorMsg: "缺少项目 ID"})
						return
					}
					c.AddParam("id", id)
				})
				item.GET("", project.GetProject)
				item.PUT("", project.ProjectCreatorPermMiddleware(), project.UpdateProject)
				item.DELETE("", project.ProjectCreatorPermMiddleware(), project.DeleteProject)
				item.GET("/receivers", project.ProjectCreatorPermMiddleware(), project.ListProjectReceivers)
				item.POST("/report", project.ReportProject)
				item.GET("/pending-payment", payment.GetPendingPayment)
			}

			// Project
			projectRouter := apiV1Router.Group("/projects")
			projectRouter.Use(oauth.LoginRequired())
			{
				projectRouter.GET("/mine", project.ListMyProjects)
				projectRouter.GET("", project.ListProjects)
				projectRouter.POST("", project.ProjectCreateRateLimitMiddleware(), project.CreateProject)
				projectRouter.PUT("/:id", project.ProjectCreatorPermMiddleware(), project.UpdateProject)
				projectRouter.DELETE("/:id", project.ProjectCreatorPermMiddleware(), project.DeleteProject)
				projectRouter.GET("/:id/receivers", project.ProjectCreatorPermMiddleware(), project.ListProjectReceivers)
				projectRouter.GET("/:id/pending-payment", payment.GetPendingPayment)
				projectRouter.POST("/:id/receive", project.ReceiveProjectMiddleware(), payment.DispatchReceive)
				projectRouter.POST("/:id/report", project.ReportProject)
				projectRouter.GET("/received/chart", project.ListReceiveHistoryChart)
				projectRouter.GET("/received", project.ListReceiveHistory)
				projectRouter.GET("/:id", project.GetProject)
			}

			// User (支付配置等用户级设置)
			userRouter := apiV1Router.Group("/users")
			userRouter.Use(oauth.LoginRequired())
			{
				userRouter.GET("/payment-config", payment.GetPaymentConfig)
				userRouter.PUT("/payment-config", payment.UpsertPaymentConfig)
				userRouter.DELETE("/payment-config", payment.DeletePaymentConfig)
			}

			// Payment 回调(易支付 GET 请求,无 session)
			paymentRouter := apiV1Router.Group("/payment")
			{
				paymentRouter.GET("/notify", payment.HandleNotifyHTTP)
			}

			// Tag
			tagRouter := apiV1Router.Group("/tags")
			tagRouter.Use(oauth.LoginRequired())
			{
				tagRouter.GET("", project.ListTags)
			}

			// Dashboard
			dashboardRouter := apiV1Router.Group("/dashboard")
			dashboardRouter.Use(oauth.LoginRequired())
			{
				dashboardRouter.GET("/stats/all", dashboard.GetAllStats)
			}

			// Admin
			adminRouter := apiV1Router.Group("/admin")
			adminRouter.Use(oauth.LoginRequired(), admin.LoginAdminRequired())
			{
				// Project
				projectAdminRouter := adminRouter.Group("/projects")
				{
					projectAdminRouter.GET("", admin.GetProjectsList)
					projectAdminRouter.PUT("/:id/review", admin.ReviewProject)
				}

				// User
				userAdminRouter := adminRouter.Group("/users")
				{
					userAdminRouter.GET("", admin.ListUsers)
				}
			}
		}
	}

	// Serve
	if err := r.Run(config.Config.App.Addr); err != nil {
		log.Fatalf("[API] serve api failed: %v\n", err)
	}
}
