# LINUX DO CDK Mini App

Linux DO 社区的 CDK 微应用。首页展示实时数据，帖子中的 `https://linux.do/apps/<应用ID>?project_id=<项目ID>` 直达领取页。项目管理、快速创建、领取历史和个人设置使用同一个 CDK 后端与数据库。

## 本地开发

工程使用 React 19、TypeScript、Vite、Tailwind CSS 和 pnpm。所有页面、样式、业务类型和构建输入都在本目录。

```bash
cd mapp
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

开发预览使用现有 Go 网页 Session。先用网页版登录，再用相同主机名打开 Vite 显示的预览地址。默认将 `/api` 代理到 `http://localhost:8000`，可以用 `CDK_PREVIEW_API` 环境变量覆盖。平台内通过 SDK 读取启动参数、跟随论坛主题，并以平台 JWT 调用清单声明的接口。

领取操作会复制当前项目的网页链接，格式为 `<网页来源>/receive/<项目ID>`。在浏览器中粘贴链接后即可使用网页版领取或续付。已领取的内容仍可在微应用查看、复制。

## 工程结构

| 位置                                               | 用途                              |
| -------------------------------------------------- | --------------------------------- |
| `src/components/`、`src/hooks/`、`src/globals.css` | 微应用自己的页面组件、交互和样式  |
| `src/lib/services/`                                | 项目、统计、支付配置的请求与类型  |
| `src/lib/platform/`、`src/lib/runtime/`            | 启动、账号、主题、导航与 SDK 适配 |
| `manifest.json`、`sdk/`                            | 平台权限、固定端点和打包工具      |

## 构建与检查

```bash
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build:test
corepack pnpm build
```

| 命令         | 配置                                | 产物                        |
| ------------ | ----------------------------------- | --------------------------- |
| `build:test` | 使用本地测试应用 ID                 | `dist/package-test/app.zip` |
| `build`      | 使用 `manifest.json` 的 `id`         | `dist/package/app.zip`      |

平台应用 ID 统一在 `manifest.json` 的 `id` 中配置。使用默认地址即可直接开发和打包。联调需要覆盖地址时，可将 `.env.example` 复制为 `.env`，只填写要覆盖的项。

`MINI_APP_API_ORIGIN` 默认是 `https://cdk.linux.do`，需与 Go 的 `mapp.public_origin` 对应。

`MINI_APP_WEB_ORIGIN` 指定领取链接对应的 CDK 网页地址。开发预览默认使用 `http://localhost:3000`，打包默认使用 `https://cdk.linux.do`。联调时将它设为使用同一套测试数据的网页地址。版本取自 manifest，可用 `MINI_APP_VERSION` 在打包时指定。

## 部署与联调

1. 将 ZIP 交给 Linux DO 的微应用管理页。
2. `/api/v1/mapp/` 转给 Go，允许 `https://linux.do` 来源的跨域请求及 `Authorization`、`Content-Type` 请求头，并暴露 `x-credit-risk-level`、`x-credit-risk-labels` 和 `x-credit-risks` 响应头。
