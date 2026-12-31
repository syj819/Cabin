# AI Agent Setup

1. **Enable Local Service**: Go to **Settings → Automation & MCP**, turn on **Enable Local CDP & MCP** (`127.0.0.1:18922`, token-authenticated; keep **Humanize CDP Input** on), and click **Test connection**.
2. **Copy Config (1 Click)**: Open **Quick Connect → Expand**, pick **Playwright MCP**, **DevTools MCP**, or **CDP Script**, and click **Copy Complete Setup** (copies Markdown with the config block + AI playbook and your live token; paste only the config block into your client's local config — JSON for Claude Code/Cursor/Windsurf/Cline, or TOML equivalents for Codex — keep private and rotate via **Reset token** anytime).
3. **Paste Into Your AI Agent or Script**:

   **MCP Agents** *(single-task default-slot setup for Claude Code, Cursor, Windsurf, Cline; use TOML in Codex)*:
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
   *(Switch to **DevTools MCP** in Quick Connect for `chrome-devtools-mcp@1.14.0` with `--no-usage-statistics --no-performance-crux`; stdio-only clients can run `node scripts/mcp-stdio.mjs` with `MULTICHROME_API_URL` and `MULTICHROME_API_TOKEN`.)*

   **Playwright / CDP Scripts** *(parallel multi-profile isolation; requires `npm i playwright`)*:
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
   *(For parallel agents, always connect to each profile's returned `wsEndpoint` and reuse `browser.contexts()[0]` instead of `newContext()`. Disconnect CDP when done to return the profile to `idle`.)*

4. **Built-in MCP Tools**: Use `list_profiles`, `start_profile`, `stop_profile`, `switch_active_profile`, and `manage_profile` (`create`, `clone`, `rotate_ip`, `clear_cache`, `import_cookies`, `export_cookies`), plus `multichrome://playbook` and `multichrome://diagnostics` for autonomous inspection and recovery.
