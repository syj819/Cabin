# AI Agent 接入

1. **开启本地服务**：进入**设置 → 自动化与 MCP**，打开**启用本地 CDP 与 MCP**（仅监听 `127.0.0.1:18922` 并校验访问密钥，建议保持开启**CDP 自动拟人化输入**），点击**测试连接**确认就绪。
2. **一键复制配置**：展开**快速接入**，选择 **Playwright MCP**、**DevTools MCP** 或 **CDP 脚本**，点击**复制完整接入**（复制含配置块与 AI 编排规则的 Markdown 并自动填入本地密钥；请仅将配置块写入本地客户端配置——Claude Code/Cursor/Windsurf/Cline 用 JSON，Codex 用对应 TOML——切勿泄露，随时可点**重置密钥**吊销旧连接）。
3. **粘贴到 AI 客户端或脚本**：

   **MCP 客户端**（默认槽单任务配置，适用 Claude Code、Cursor、Windsurf、Cline；Codex 请改写为 TOML）：
   ```json
   {
     "mcpServers": {
       "cabin": { "url": "http://127.0.0.1:18922/t/<ACCESS_TOKEN>/mcp" },
       "playwright": {
         "command": "npx",
         "args": ["-y", "@playwright/mcp@0.0.86", "--cdp-endpoint", "ws://127.0.0.1:18922/t/<ACCESS_TOKEN>/devtools/browser"]
       }
     }
   }
   ```
   （偏好 `chrome-devtools-mcp@1.14.0` 可在快速接入切到 **DevTools MCP** 标签，已默认禁用 `--no-usage-statistics --no-performance-crux`；仅支持 stdio 的客户端可运行 `node scripts/mcp-stdio.mjs` 并传入 `MULTICHROME_API_URL` 与 `MULTICHROME_API_TOKEN`。）

   **Playwright / CDP 脚本**（多环境并发推荐，需先安装 `npm i playwright`）：
   ```javascript
   import { chromium } from 'playwright';
   const token = process.env.CABIN_TOKEN;
   const res = await fetch('http://127.0.0.1:18922/api/v1/profiles/start', {
     method: 'POST',
     headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
     body: JSON.stringify({ name: 'Profile-1' }),
   });
   if (!res.ok) throw new Error(await res.text());
   const { data } = await res.json();
   const browser = await chromium.connectOverCDP(data.wsEndpoint, { headers: { Authorization: `Bearer ${token}` } });
   const page = browser.contexts()[0].pages()[0] || (await browser.contexts()[0].newPage());
   ```
   （并发场景务必连接各环境专属 `wsEndpoint` 并复用 `browser.contexts()[0]`，不要调用 `newContext()`；任务结束断开 CDP 即可让环境立即回归空闲。）

4. **内置 MCP 工具**：提供 `list_profiles`、`start_profile`、`stop_profile`、`switch_active_profile`、`manage_profile`（创建、克隆、换 IP、清缓存、导入/导出 Cookie）及 `multichrome://playbook`、`multichrome://diagnostics`，支持 AI Agent 自主排障与闭环执行。
