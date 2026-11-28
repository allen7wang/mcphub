# 枢管 MCPHub · 产品分析

> 编写日期：2026-11-28。外部数据的访问日期均为 2026-11-28。「估算」表示推算，「待核实」表示未找到一手来源。返回 [摘要](README.md)。

## 1. 问题与使用场景

MCP（Model Context Protocol）让 AI 客户端调用外部工具。工具一多，就会出现四个问题：

- **配置分散**：每个客户端（Claude Code、Cursor、Cherry Studio）都要各配一遍 MCP 服务器，密钥散落在各自的配置文件里。
- **上下文膨胀**：每个工具的定义都要占用模型上下文。项目在 [CONTEXT.md](../CONTEXT.md) 中把这叫作 Definition Cost / Context Footprint。
- **权限与凭据**：多人共用一台服务器时，每个人应该用自己的密钥，而不是共享同一把。
- **运维**：服务器挂了、调用失败、延迟变高，需要有地方能看到。

场景：

| 场景 | MCPHub 的做法 |
| --- | --- |
| 一个端点给所有客户端用 | 按全部、分组、单服务器或智能路由暴露 MCP 端点（`src/services/mcpService.ts`、`src/services/groupService.ts`） |
| 工具太多，上下文吃紧 | 智能路由只注册元工具，用向量检索找到所需工具（`src/services/smartRoutingService.ts`、`src/services/vectorSearchService.ts`）；按服务器和分组统计上下文占用（`src/services/contextCostService.ts`） |
| 团队共用但各用各的密钥 | 个人凭据加密存储，stdio 进程按用户隔离（`src/services/credentialBindingService.ts`、`src/services/principalRuntimeService.ts`、[文档](../docs/zh/features/per-user-credentials.mdx)） |
| 对接需要 OAuth 的远程服务 | 同时提供 OAuth 客户端和服务端模式（`src/services/oauthService.ts`、`src/services/oauthServerService.ts`） |
| 排查调用问题 | 活动日志、健康检查、指标（`src/services/activityLoggingService.ts`、`src/services/metricsService.ts`） |

## 2. 用户画像

| 画像 | 描述 | 核心需求 | 与 fork 的关系 |
| --- | --- | --- | --- |
| **A. Allen（内部）** | 产品经理，个人工作台中有 18 个项目，同时使用多个 AI CLI | 一个端点管理全部 MCP；在工作台里随手查看和调整 | Fork 的唯一用户 |
| **B. 个人重度用户** | 同时使用 3 个以上 AI 客户端、10 个以上 MCP 服务器的开发者 | 少配几遍，降低上下文成本 | 上游免费版已经满足 |
| **C. 小团队技术负责人** | 5–50 人，需要统一凭据、权限和审计 | 个人凭据、分组可见性、SSO | 上游 Enterprise 或咨询服务的目标客户 |

## 3. 核心功能与差异化

### 3.1 上游能力（fork 全部继承）

- **聚合与路由**：支持 SSE、Streamable HTTP 和 stdio 传输；配置热更新；可设置服务器别名。
- **智能路由**：
  - 用向量检索挑选工具，可接入自带的向量库；
  - v1.3.2 新增 Code Mode 沙箱（第一阶段），fork 尚未包含。
- **访问控制**：
  - 支持 OAuth 2.0、Bearer Key（以 SHA-256 哈希存储，#1387）、Better Auth 社交登录；
  - 可按服务器、分组控制 Tool、Prompt 和 Resource 的可见性。
- **运维**：
  - 日志、健康检查、工具结果压缩（`src/services/toolResultCompressionService.ts`）；
  - 可用 PostgreSQL 存储配置；
  - 提供 CLI（`src/cli/`）和 Web 控制台（`frontend/`）。
- **商业化相关代码**：
  - 托管模式（`src/services/hostedMode.ts`，由环境变量 `HUB_MODE=hosted` 开启）；
  - 托管控制面客户端（`src/services/hostedControlPlaneClient.ts`）；
  - 云端市场（`src/services/cloudService.ts`）。

### 3.2 Fork 独有内容

| 提交 | 内容 | 文件 |
| --- | --- | --- |
| `08d6fc4` | 把 fork 镜像发布到 GHCR，标签为 `edge` 和 `sha-*` | `.github/workflows/build.yml`、`docs/*/configuration/docker-setup.mdx` |
| `505352e` | GitHub Pages 网页运行包：静态前端在浏览器里填写 HTTPS 后端地址；重写 `fetch` 请求；前端改动只有 2 行 | `scripts/github-pages.py`、`scripts/pages-connection.js`、`.github/workflows/publish-web.yml`、`frontend/src/utils/runtime.ts`、`frontend/vite.config.ts` |

**结论：** Fork 的差异全部在「怎么部署到工作台」，没有面向用户的功能差异。其中 `pages-connection.js` 通过替换 `window.fetch` 改写请求地址。上游前端的请求路径一变，它就可能失效，是脆弱点。

## 4. 竞品对比

| 产品 | 许可 | 部署 | 关键能力 | 价格 |
| --- | --- | --- | --- | --- |
| **MCPHub（上游）** | Apache-2.0，2,771 star | 自托管：Docker / npm | 智能路由、个人凭据、OAuth、上下文成本统计 | 开源版免费；Enterprise 即将推出，一次性永久授权，价格未公布；可接定制开发 [1] |
| **MetaMCP** | MIT，2,760 star | 自托管：Docker | 命名空间、端点、中间件、Inspector | 免费 [2] |
| **IBM ContextForge** | Apache-2.0，4,898 star | 自托管：PyPI、容器、Helm | 统一接入 MCP、A2A 和 REST/gRPC，40 多个插件，OpenTelemetry | 免费；IBM Elite Support 付费（二手来源）[3] |
| **Docker MCP Gateway** | MIT，1,651 star | 随 Docker Desktop 提供，也可装在 Engine 上 | 每个服务器跑在独立容器中，自动注入凭据 | 免费；治理层需联系销售 [3] |
| **Kong AI Gateway** | 核心 Apache-2.0，MCP 插件属于企业版 | 自托管 / Konnect | MCP 代理和 OAuth2 插件，可由 REST 自动生成工具 | 企业版需询价 [3] |
| **AWS Bedrock AgentCore Gateway** | 闭源托管 | AWS | 全托管 | 每 1,000 次调用 $0.005（二手来源）[3] |

star 数为 GitHub API 在 2026-11-28 的读数。

**MCPHub 的相对优势**：
- 中文文档和中文社区；
- 个人凭据和上下文成本这两项做得细。

**MCPHub 的相对劣势**：
- 没有大厂背书；
- 没有容器级隔离，Docker 方案的隔离更强；
- 企业版尚未推出。

## 5. 现状评估（fork）

| 维度 | 评估 |
| --- | --- |
| 成熟度 | 上游迭代很快（v1.3.0 → v1.3.2 只用了 6 天），有约 293 个测试文件。Fork 版本号为 `dev`，没有自己的发布标签。 |
| 同步债 | 落后 106 个提交。Fork 的 2 个提交改动的文件很少（README 末尾、CI、脚本，以及 2 行前端代码），所以同步成本低，但需要定期执行。 |
| 安全 | **缺少 #1568**：Better Auth 会话按 `ssoUserId` 严格绑定，修复跨用户访问会话。**缺少 #1566**：依赖和镜像中的高危 CVE。已包含 GHSA-vgj6-pm6x-8g97（Prompt / Resource 访问控制）和持久化凭据密钥（#1393）。 |
| 运行面风险 | stdio 服务器通过 `npx`、`uvx` 执行第三方代码，存在供应链风险。数据库模式必须妥善保存 `MCPHUB_CREDENTIAL_ENCRYPTION_KEY`，密钥丢失后凭据无法恢复。 |
| 网页运行包 | Pages 前端需要后端开放 CORS。使用 Cookie 时还要允许跨站凭据，CSRF 风险随之上升，应优先用 Bearer Key。后端地址只存在浏览器里，不随发布包提供令牌。 |
| 暴露面 | 工作台卡片限制只能经 tailnet 访问，可以抵消一部分风险，但这不能代替及时打补丁。 |

## 6. 路线图建议（围绕 fork 的去留）

| 时间 | 做什么 | 怎么验证 |
| --- | --- | --- |
| **3 个月** | ① 同步上游 v1.3.2，以后每月同步一次。② 在上游提 issue 或 PR，支持「运行时注入后端基础地址」。③ 把 Pages 构建迁到 `allen7wang/mcphub-web`，从上游标签构建；镜像改用上游的 `samanhappy/mcphub`。 | 同步耗时少于 30 分钟；工作台卡片功能不退化；上游是否回应 |
| **6 个月** | 上游合并后，归档 fork，工作台直接指向上游版本。在自用场景里试用智能路由和 Code Mode，记录上下文节省的比例。 | Fork 提交数降为 0；上下文占用下降 ≥ 30% |
| **12 个月** | 视咨询需求决定：把自己的 MCP 治理经验整理成可交付的方案（服务器清单、凭据策略、分组模板）；或申请上游的 Enterprise 设计伙伴。 | 是否有 ≥ 3 个付费咨询，或成为设计伙伴 |

## 来源

[1] MCPHub 定价页：https://www.mcphub.app/pricing
[2] MetaMCP 仓库：https://github.com/metatool-ai/metamcp
[3] Tyk，《Best MCP gateways for enterprise (2026)》（二手汇总）：https://tyk.io/learning-center/best-enterprise-mcp-gateways/ ；以及 https://agentsecurityindex.com/compare/open-source-mcp-gateways/
