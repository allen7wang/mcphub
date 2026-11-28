# 枢管 MCPHub · 商业化分析

> 编写日期：2026-11-28。外部数据的访问日期均为 2026-11-28。「估算」表示推算，「待核实」表示未找到一手来源。金额单位为美元，另有标注的除外。返回 [摘要](README.md)。

## 1. 市场规模与趋势

| 指标 | 数据 | 来源 |
| --- | --- | --- |
| MCP 治理 | 2025-12-09，Anthropic 把 MCP 捐给 Linux Foundation 下的 Agentic AI Foundation，与 OpenAI、Block 共同发起 | [1] |
| SDK 下载量 | 2025-12 时每月超过 9,700 万次（Python 与 TypeScript 合计） | Anthropic 捐赠公告的转述 [1] |
| 注册服务器数 | 官方 MCP Registry 在 2026-11-15 约有 64,935 个服务器，一年前约 2,000 个 | 第三方追踪站点，待核实 [2] |
| 企业落地 | 41% 的受访软件组织已在有限或广泛的生产环境中使用 MCP 服务器 | Stacklok 2026 报告的转述，待核实 [2] |
| 开发者基础 | 65.9% 的开发者在工作中使用 AI 编码助手或 Agent | Stack Overflow 2026 [3] |
| 网关市场规模 | 没有找到可信的分析机构数字 | 待核实 |

**趋势：**

1. **网关成为企业标配，供给也迅速变多。**
   - 大厂：Docker、IBM（ContextForge）、Kong（Agent Gateway，3.14 版起）、AWS（AgentCore）、Microsoft、Cloudflare 都已推出方案。
   - 开源：MetaMCP、Unla、agentgateway 等 [4]。
2. **独立的托管 MCP 代理难以维持。** Arcade 于 2026-08-05 收购 Smithery。2026-10-31，Smithery 关停了代理、托管 URL 和 API，只保留免费目录 [5]。
3. **约 80% 的热门 MCP 服务器由厂商自己托管远程端点**（二手来源 [2]）。「替用户跑 stdio 服务器」的需求在减少，网关的价值正转向身份、权限和审计。

## 2. 竞品价格基准

| 产品 | 模式 | 价格 |
| --- | --- | --- |
| MCPHub 上游 | 开源免费；Enterprise 一次性永久授权；定制开发；设计伙伴 | Enterprise 价格未公布，状态为「即将推出」[6] |
| Composio | 托管，按调用量计费 | 免费档每月 2 万到 10 万次调用；付费档约每月 $18–29 起。各来源说法不一，待核实 [5] |
| AWS AgentCore Gateway | 托管，按量计费 | 每 1,000 次调用 $0.005 [4] |
| Cloudflare Workers（自建远程 MCP） | 托管运行时 | 免费档每天 10 万次请求；付费档每月 $5 起 [7] |
| Kong、Docker 治理层 | 企业销售 | 需询价 [4] |
| Glama | 托管 | 每月 $9 起（二手来源）[5] |

## 3. 商业模式评估

| 模式 | 许可是否允许 | 适配度 | 理由 |
| --- | --- | --- | --- |
| **内部工具价值** | 是 | **高** | 工作台里已经在用，主要成本是同步维护 |
| **贡献上游** | 是 | **高** | 只有 2 行前端改动和 1 个可配置点，合入上游后 fork 的维护成本降为 0 |
| 咨询与集成 | 是 | 中 | 用上游开源版交付，卖的是落地经验，不是代码 |
| 托管 SaaS | 是（Apache-2.0 允许，但不能用 MCPHub 商标） | 低 | 上游已有托管模式；大厂按量计费；Smithery 已退出 |
| 企业插件或商业版 | 是 | 低 | 与上游 Enterprise 直接竞争，还会损害和维护者的关系 |
| 付费支持订阅 | 是 | 低 | 不是维护者，缺乏权威；上游提供维护者直连 |

**推荐组合：** 内部工具 + 贡献上游。咨询作为可选项，用低成本实验验证后再决定。

**咨询定价建议（估算，没有可对标的公开中文报价）：**

- **「MCP 网关落地包」¥3,000–8,000 / 次**：1–2 人日。内容包括：
  - 部署上游 MCPHub；
  - 整理服务器清单和分组；
  - 配置个人凭据和 OAuth；
  - 交付运维手册。
- **「月度维护」¥500–1,500 / 月**：每月同步上游、处理安全补丁、更新服务器。
- **定位参照**：托管产品每月 $9–29 起，大厂方案按量计费或需询价。只有对「数据不出内网」有要求的客户，才会为自托管落地付咨询费。

## 4. 渠道与上市策略（仅咨询方向）

1. **中文开发者社区**：在掘金、V2EX、即刻发布实战文章，例如「用 MCPHub 给团队统一管理 MCP 凭据」。上游作者活跃于中文社区，并接受微信赞助，联合发布更容易被接受。
2. **上游合作**：申请 Enterprise 设计伙伴，或在上游 Discord 提供中文支持，建立信誉。
3. **个人作品集**：把工作台中的实际用法写成案例，引流到个人主页。
4. **不投放广告**：先用实验 4 验证有没有需求。

## 5. 成本结构与单位经济（估算）

**自用：**

| 项目 | 金额 | 说明 |
| --- | --- | --- |
| 运行 | $0–20 / 月 | 跑在现有机器上增量为 0；单独租 2 核 4G VPS 约 $10–20 |
| 智能路由的嵌入调用 | 可忽略 | 几百个工具的定义只需一次性嵌入 |
| 维护 | 每月约 0.5–1 小时 | 同步上游和打补丁 |
| 收益 | 每月省约 1–2 小时 | 不用在多个客户端重复配置 MCP，也少排查一些故障 |

**托管 SaaS（假设情景，用来说明为什么不做）：**

| 项目 | 估算 |
| --- | --- |
| 单个 stdio 服务器内存 | 约 100–300 MB |
| 一台 4 GB 机器可承载的活跃服务器 | 约 10–20 个 |
| 每个租户（5 个服务器）的成本 | 约 $3–8 / 月 |
| 市场价位 | $9–29 / 月 |
| 未计入 | 合规认证、凭据托管责任、客服 |

结论：毛利很薄，责任却很重。

**咨询：**

- 单个项目收入 ¥3,000–8,000，耗时 1–2 人日，毛利主要取决于时间成本。
- 每月 1 单即可覆盖维护成本，但规模上不去。

## 6. 风险与合规

| 风险 | 说明 | 对策 |
| --- | --- | --- |
| Apache-2.0 义务 | 分发时必须附带 LICENSE；修改过的文件要有显著的修改说明（第 4(b) 条）；上游有 NOTICE 时须保留（目前没有）；第 6 条不授予商标权 | Fork 的修改在提交说明和文档中标明；任何对外服务都不能用「MCPHub」名称和 Logo |
| 第三方 MCP 服务器的许可 | 替他人运行 stdio 服务器，等于运行和分发它们的代码，有些可能是 AGPL 等网络条款许可 | 对外交付前逐个核对许可 |
| 凭据安全 | 网关集中存放各种第三方令牌，一旦泄露影响全部工具 | 及时同步上游安全修复（当前缺 #1566、#1568）；妥善保管加密密钥；只经 tailnet 暴露 |
| 跨站访问 | Pages 前端需要开放 CORS；如果用 Cookie，还要允许跨站凭据 | 优先用 Bearer Key（已支持过期，上游 v1.3.2）；CORS 只允许工作台来源 |
| 数据隐私 | 活动日志可能包含工具参数中的个人信息 | 设置日志保留期限；对外服务时要符合个人信息保护法和 GDPR |
| 和上游的关系 | 做竞争性商业版会失去维护者的善意 | 只做贡献和咨询 |

## 7. 低成本验证实验

| # | 实验 | 做法 | 成功标准 | 成本 |
| --- | --- | --- | --- | --- |
| 1 | 自用盘点 | 两周内统计活动日志中的调用数、接入的客户端数和服务器数 | 每周 ≥ 50 次调用，且有 ≥ 3 个客户端时保留网关；否则改为各客户端直接配置 | 0.5 小时 |
| 2 | 同步成本测量 | 把 2 个 fork 提交变基到 v1.3.2，记录耗时和冲突 | ≤ 30 分钟，且只有 README 冲突 | 0.5 小时 |
| 3 | 上游提案 | 提出「运行时注入后端基础地址」的 issue 或小 PR | 14 天内得到回应，60 天内合并；合并后归档 fork | 2 小时 |
| 4 | 咨询假门 | 在 2 个中文社区发服务帖并附表单 | 30 天内 ≥ 3 条有效咨询，且 ≥ 1 个客户愿意支付 ≥ ¥3,000 | 半天 |
| 5 | 设计伙伴申请 | 按上游定价页申请 Enterprise 设计伙伴 | 30 天内获得回应 | 1 小时 |

## 来源

[1] Wikipedia，「Model Context Protocol」词条，含 AAIF 捐赠与 SDK 下载量：https://en.wikipedia.org/wiki/Model_Context_Protocol ；Atlan 的转述：https://atlan.com/know/what-is-model-context-protocol/
[2] Digital Applied，《MCP Adoption Statistics 2026》（第三方汇总，待核实）：https://www.digitalapplied.com/blog/mcp-adoption-statistics-2026-model-context-protocol
[3] Stack Overflow Developer Survey 2026 · AI：https://survey.stackoverflow.co/2026/ai/data
[4] Tyk，《Best MCP gateways for enterprise (2026)》：https://tyk.io/learning-center/best-enterprise-mcp-gateways/
[5] Scalekit，《Hosted MCP Servers Compared》：https://www.scalekit.com/blog/hosted-mcp-servers-compared ；Toolfolio：https://toolfolio.com/articles/best-composio-alternatives-for-ai-agents-2026-mcp-gateways-tool-platforms-and-pay-per-call-catalogs-compared
[6] MCPHub 定价页：https://www.mcphub.app/pricing
[7] FutureAGI 对 Cloudflare Workers 价格的转述：https://futureagi.com/blog/best-mcp-gateways-2026/
