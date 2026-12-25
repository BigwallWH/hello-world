# hello-world

This is Bigwall!

一个现代全栈服务架构的 **Hello World Service Gateway** —— 集成多语言动态路由 Web API、语境风格切换、全球边缘节点扇出广播（Fan-out）以及基于 SSE 的实时状态遥测仪表盘。

## 核心特性

- **多语言动态路由网关**：原生支持 `zh-CN`、`en-US`、`ja-JP`、`fr-FR`、`de-DE`、`es-ES`、`ar-SA`（含 RTL 双向排版）、`ko-KR`、`hi-IN`、`pt-BR` 10 个语言区域及短别名匹配。
- **智能内容协商**：`GET /api/v1/hello` 自动解析请求头 `Accept-Language` 权重并路由到最佳区域节点。
- **四种语境变体**：支持 `standard`（标准）、`formal`（礼宾）、`poetic`（文学）与 `geek`（极客协议）四种输出风格。
- **实时遥测与链路追踪**：内置零依赖滑动窗口吞吐率（RPS）统计、P50/P95/P99 微秒级延迟分位数、各区域命中分布以及环形缓冲区请求追踪日志，通过 `GET /api/v1/events` (Server-Sent Events) 秒级推送到前端面板。

## 快速运行

本项目基于原生 Node.js (>= 18) 与 Vanilla HTML/CSS/JS 构建，**零第三方 npm 依赖**：

```bash
# 启动全栈服务（默认监听 http://localhost:3000）
npm start

# 运行自动化集成测试
npm test
```

## Web API 路由一览

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/v1/hello` | 根据 `Accept-Language` 或 `?locale=` 自动协商语言返回问候 |
| `GET` | `/api/v1/hello/:locale` | 动态路径路由（支持 `?name=Bigwall&tone=standard\|formal\|poetic\|geek`） |
| `POST` | `/api/v1/hello/batch` | 多区域并发扇出广播，一次请求获取多国节点问候载荷 |
| `GET` | `/api/v1/locales` | 查询所有已注册语言区域、时区、边缘节点代号与支持的语境 |
| `GET` | `/api/v1/metrics` | 获取服务吞吐率、延迟分位数、内存占用与最近请求追踪快照 |
| `GET` | `/api/v1/events` | SSE 实时遥测事件流 |
| `GET` | `/api/v1/health` | 服务健康检查探针 |
