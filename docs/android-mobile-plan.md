# Android 移动端供应商连通性测试器方案

## 1. 目标

做一个 Android 独立应用，用于测试从 PC 端导入的 Claude/Codex 供应商是否能够连通并正常返回结果。

Android 端不读取 PC 上的 CC Switch 数据库，也不做 Claude Desktop 同步，不提供账号、云端服务或远程控制电脑功能。

数据流：

```text
PC 端 CC Switch 数据库
        │
        └─ PC 端导出 JSON（包含明文 API Key）
                         │ 文件传输/分享
                         ▼
                  Android 端导入
                         │
                         ▼
                  供应商连通性测试
```

## 2. 已确定的范围

### 必须支持

1. 导入 PC 端生成的 JSON 文件。
2. 展示 Claude 和 Codex 供应商。
3. 按名称或地址搜索。
4. 查看供应商地址、协议、模型和脱敏 Key。
5. 修改单个供应商的测试模型。
6. 单个测试供应商。
7. 批量测试供应商。
8. 显示成功/失败、HTTP 状态、耗时、错误分类和错误详情。
9. 保存最近测试结果。
10. 清空已导入的供应商和本地密钥。

### 明确不做

- 不直接读取 Windows 的 `%USERPROFILE%\\.cc-switch\\cc-switch.db`。
- 不同步到 Claude Desktop。
- 不修改 PC 端 CC Switch 数据库。
- 不做手机控制电脑。
- 不做登录账号、云端同步或服务器中转。
- 不做后台定时检测。
- 不自动重试请求。
- 不自动发现 Windows 系统代理。

## 3. 推荐技术路线

推荐单独建立 `mobile/` Android 项目：

```text
Capacitor + Vite + TypeScript
                    │
                    ├─ Android WebView UI
                    └─ Capacitor 原生插件
                         ├─ 文件导入
                         ├─ 安全存储
                         └─ 原生 HTTP 请求
```

理由：

- 当前 PC 端界面是原生 HTML/CSS/JavaScript，没有 React/Vue 运行时，迁移 UI 的成本较低。
- `src/core.js` 中的请求构造、协议判断、响应文本提取和错误分类可以抽取复用。
- Electron 的主进程、IPC、Tray、Windows 代理和 `sql.js` 数据库逻辑不适合直接带到 Android。
- Android WebView 直接 `fetch` 可能遇到供应商接口的 CORS 限制，因此请求应由 Android 原生 HTTP 层执行。

不建议第一版使用 Kotlin/Compose 重写全部界面：这会放弃现有 UI 和交互的复用，工作量约增加一倍。

## 4. PC 导出 JSON 协议

当前 PC 端导出格式如下：

```json
{
  "version": 1,
  "exportedAt": "2026-08-27T13:08:40.470Z",
  "providers": [
    {
      "id": "claude:myclaude-1787641871196",
      "name": "胖猫",
      "type": "claude",
      "baseUrl": "https://example.com/v1",
      "apiKey": "sk-example",
      "authType": "bearer",
      "protocol": "anthropic-messages",
      "model": "claude-opus-5",
      "websiteUrl": "https://example.com"
    }
  ],
  "skippedCount": 0
}
```

### 顶层字段

| 字段 | 类型 | 要求 |
|---|---|---|
| `version` | number | 必须为 `1`。未知版本拒绝导入并提示升级。 |
| `exportedAt` | string | ISO 8601 时间，仅用于展示和排查。 |
| `providers` | array | 可为空，但为空时提示没有可测试供应商。 |
| `skippedCount` | number | PC 端统计的不可导出数量，仅用于提示，不作为 Android 判断依据。 |

### 供应商字段

| 字段 | 类型 | 要求 |
|---|---|---|
| `id` | string | 导出时使用 PC 端复合 `providerKey`，作为 Android 本地唯一 ID。 |
| `name` | string | 展示名称。 |
| `type` | `claude`/`codex` | UI 分组依据。 |
| `baseUrl` | string | 供应商基础地址。导入时必须是合法 URL；首版只允许 HTTPS。 |
| `apiKey` | string | 明文密钥，只在本地安全存储和请求时使用。 |
| `authType` | `api-key`/`bearer` | Claude `api-key` 使用 `x-api-key`；其他情况使用 Bearer。 |
| `protocol` | `anthropic-messages`/`openai-responses`/`openai-chat` | 请求协议。未知协议拒绝该条记录。 |
| `model` | string | 默认测试模型，可在 Android 端修改。 |
| `websiteUrl` | string | 可选，仅用于打开或展示供应商主页；首版可以只展示。 |

### 导入规则

- 默认采用“导入文件替换当前列表”，不自动合并，避免同一供应商留下多个密钥版本。
- `id` 重复时以后出现的记录覆盖前一条，导入结果中应提示重复数量；更严格的实现也可以直接拒绝重复文件。
- 缺字段、类型错误、未知协议、非法 URL、空 Key 不得静默转换成默认值；该条记录标为导入失败并显示原因。
- 导入成功后只保存规范化后的有效记录，不保存原始 JSON 文本。
- `skippedCount` 不应导致整份文件导入失败。

## 5. 请求行为

Android 端应复用 PC 端 `src/core.js` 的协议语义，不能自行发明另一套字段映射。

### Claude Messages

- URL：`baseUrl + /messages`，沿用 PC 端的 `/v1` 规范化规则。
- Header：
  - `content-type: application/json`
  - `accept: application/json`
  - `anthropic-version: 2023-06-01`
  - `x-app: cli`
  - `anthropic-client-platform: claude_code_cli`
  - `x-claude-code-session-id: <UUID>`
  - `x-api-key: <apiKey>`（`authType=api-key`）
  - `authorization: Bearer <apiKey>`（`authType=bearer`）
- Body：`model`、`max_tokens: 64`、单条 user message。

### OpenAI Responses

- URL：`baseUrl + /responses`。
- Header：Bearer Authorization、Codex 兼容的 `user-agent`、`originator`、`session-id`、`thread-id`、`x-client-request-id`。
- Body：`model`、`max_output_tokens: 64`、`store: false`、`input`。

### OpenAI Chat Completions

- URL：`baseUrl + /chat/completions`。
- Header：Bearer Authorization。
- Body：`model`、`max_tokens: 64`、`stream: false`、单条 user message。

### 超时和并发

- 默认超时建议 30 秒；允许后续调整到 60～120 秒。
- 不自动重试。
- 批量测试建议最多 3 个并发请求，和 PC 端当前行为保持一致。
- 单个供应商失败不能阻塞其他供应商。
- 每个请求必须在 finally 中释放原生 HTTP 资源。

## 6. Android 数据和安全

### 密钥存储

- API Key 不放在 WebView `localStorage`、明文 SQLite 或普通 JSON 文件中。
- 使用 Android Keystore 加密保存，推荐通过 Capacitor Secure Storage 插件或自建最小原生桥接实现。
- 数据模型中将非敏感供应商信息和密钥分离：
  - 普通存储：`id/name/type/baseUrl/authType/protocol/model/websiteUrl`
  - 安全存储：`provider:<id>:apiKey`
- UI 只显示脱敏 Key，例如 `sk-a...test`。

### 导入文件处理

- Android 文件选择器只读取用户主动选择的 JSON 文件。
- 解析完成后不保留原始文件 URI，除非未来明确需要“重新导入”。
- 导入完成后提示：文件包含明文密钥，建议删除或转移原文件。
- 导出 JSON 不应提交到 Git、日志、崩溃报告或网络服务。

### 网络安全

- 首版只允许 `https://`。
- 不关闭 TLS 证书校验。
- 不支持用户自定义 CA 或明文 HTTP，除非后续有明确测试需求并增加显式安全警告。
- API Key 只能放在 HTTPS 请求头，不放进 URL、错误详情或测试历史。

## 7. UI 设计

首版可复用 PC 端视觉和交互，但按手机布局重排：

- 顶部：应用标题、导入按钮、清空按钮。
- Tab：全部 / Claude / Codex。
- 搜索框：名称和 Base URL。
- 供应商卡片：名称、协议、地址、模型输入、Key 脱敏信息、测试按钮、状态。
- 底部或悬浮操作：测试选中项。
- 测试结果：成功/失败、HTTP 状态、耗时、错误分类、网络错误详情。
- 历史记录：每个供应商保留最近 10 条即可；如果 MVP 想更简单，可以先只保留最近一次。

移动端必须考虑：

- 小屏宽度下不能出现横向滚动。
- 模型输入框和按钮使用触摸友好的尺寸。
- 长 URL 和错误详情允许换行，不能撑破卡片。
- 批量测试过程中禁用重复操作入口。
- 导入、清空和批量测试等状态变更要有二次确认或明确提示。

## 8. 推荐目录结构

建议新增独立目录，不改动 PC 端 Electron 构建：

```text
mobile/
  package.json
  capacitor.config.ts
  vite.config.ts
  src/
    index.html
    app/
      types.ts
      import-schema.ts
      storage.ts
      request.ts
      state.ts
      ui.ts
      styles.css
  android/
    ... Capacitor generated project ...
```

可抽取的共享代码建议放在：

```text
shared/
  provider-core.js
```

第一版不要直接让 Android import `src/main.js` 或 `src/preload.js`，因为其中包含 Electron、Windows 文件路径和 IPC 逻辑。

## 9. 实现顺序

### 阶段一：协议和数据层

1. 定义 TypeScript 类型：`MobileExport`、`MobileProvider`、`TestResult`。
2. 实现 JSON 解析和严格校验。
3. 写导入测试：合法文件、未知版本、缺字段、非法 URL、重复 ID、空供应商。
4. 实现供应商普通信息存储和 Keystore 密钥存储。

验收：导入后重启应用，供应商仍在，Key 不出现在普通存储和日志中。

### 阶段二：请求层

1. 从 PC 端 `core.js` 抽取协议构造逻辑。
2. 实现 Android 原生 HTTP 桥接。
3. 实现超时、取消、HTTP 错误、TLS/DNS/连接错误映射。
4. 写本地 mock server 测试三种协议的 URL、Header 和 Body。

验收：每种协议都能验证请求格式；单条失败不影响批量任务。

### 阶段三：手机 UI

1. 实现导入、清空、Tab、搜索。
2. 实现单条测试和批量测试。
3. 实现结果状态、历史和错误展示。
4. 做小屏、深色系统主题、旋转和返回键检查。

验收：不横向溢出；测试中不能重复提交；错误信息可读。

### 阶段四：打包和发布

1. 配置 Android application ID、图标和版本号。
2. 配置文件选择权限和网络权限。
3. 生成 debug APK，真机验证。
4. 生成 release APK/AAB，并记录 SHA256。

验收：全新安装、升级安装、卸载后重新安装均正常；清空操作确实删除密钥。

## 10. 验收清单

### 导入

- [ ] 能导入当前 PC 端导出的 JSON。
- [ ] `version !== 1` 时给出明确错误。
- [ ] 缺少地址、Key、协议或模型的记录不会被静默修复。
- [ ] 重复 ID 有明确处理结果。
- [ ] 导入文件替换当前列表。

### 测试

- [ ] Claude Messages 请求头和路径正确。
- [ ] OpenAI Responses 请求头和路径正确。
- [ ] OpenAI Chat 请求头和路径正确。
- [ ] 成功结果显示摘要和耗时。
- [ ] HTTP 错误显示状态码和服务端错误。
- [ ] DNS、超时、TLS、连接重置等错误能区分。
- [ ] 不自动重试。
- [ ] 批量任务最多 3 并发，单个失败不阻塞其他任务。

### 安全

- [ ] API Key 不进入日志、URL、错误详情和普通存储。
- [ ] 清空操作删除普通配置和安全存储中的 Key。
- [ ] 默认拒绝 HTTP。
- [ ] 不上传供应商配置和测试结果。

### 体验

- [ ] 手机小屏无横向滚动。
- [ ] 导入、清空和批量测试有清晰反馈。
- [ ] 测试过程中按钮有 disabled/loading 状态。
- [ ] 长地址和错误详情可换行。

## 11. 下一次会话开工提示

下一次实现时建议从以下顺序开始：

1. 阅读本方案和当前 PC 端 `src/core.js`、`src/request-client.js`。
2. 创建 `mobile/` Capacitor 项目，不改 PC 端入口。
3. 先实现 `MobileExport` JSON 校验和单元测试。
4. 再实现一个不带 UI 的单供应商请求流程。
5. 最后接入手机 UI、Keystore 和 APK 打包。

第一版的成功标准不是功能最多，而是：导入当前 PC 导出的 JSON 后，能安全地对 Claude/Codex 供应商发送一次真实请求，并清楚显示连通性结果。
