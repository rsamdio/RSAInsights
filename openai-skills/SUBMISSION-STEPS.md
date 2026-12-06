# OpenAI / ChatGPT: submit / update Rotaract Insights

Ship package **1.1.0**. This version was prepared in-repo earlier but not uploaded yet, so use **1.1.0** (not 1.2.0).

## Package to upload

| Item | Value |
|---|---|
| ZIP | `rotaract-insights.zip` (repo root; also `public/rotaract-insights.zip` and `openai-skills/rotaract-insights-plugin-bundle.zip`) |
| Package `name` in plugin.json | `app-6ab5fc441f8c81919b26dbd012f277f7` (must match existing OpenAI plugin id) |
| Display name | Rotaract Insights |
| Version | `1.1.0` |
| MCP endpoint | `https://insights.rsamdio.org/api/mcp` |
| Docs | `https://insights.rsamdio.org/docs` |
| Manifest | `https://insights.rsamdio.org/.well-known/mcp-server.json` |
| Live listing | https://chatgpt.com/plugins/plugin_asdk_app_6ad0c19aaa448191806eefd29e8edec7 |

ZIP root must contain: `plugin.json`, `mcp.json`, `assets/`, `skills/` (do not nest another folder).

Do **not** include `interface.screenshots` in `plugin.json` (OpenAI rejects it for non-UI MCP plugins). Keep at most **3** `defaultPrompt` strings. Assets in the ZIP should be icons only (`icon`, `icon-dark`, `logo`, `logo-dark`).

## Before you upload

1. Deploy the current site so production matches this package.
2. Confirm:
   - `https://insights.rsamdio.org/.well-known/mcp-server.json` shows **15 tools**, **9 resources**, **4 prompts**
   - `https://insights.rsamdio.org/docs` loads the MCP setup guide
   - `https://insights.rsamdio.org/api/mcp` responds to initialize / tools/list

## Submit / update steps (existing published app)

1. Open the OpenAI Apps / plugin developer portal for **Rotaract Insights**.
2. Open the existing app (same listing as the ChatGPT URL above).
3. Upload / replace the package with `rotaract-insights.zip` and set version **1.1.0**.
4. Confirm listing fields from `plugin.json`:
   - Display name: Rotaract Insights
   - Short description: South Asia Rotaract Analytics
   - Privacy: `https://insights.rsamdio.org/privacy`
   - Terms: `https://insights.rsamdio.org/terms`
   - Support: `https://insights.rsamdio.org/contact`
   - Docs / help: `https://insights.rsamdio.org/docs`
5. Re-connect or refresh the MCP server URL if the portal asks:
   - `https://insights.rsamdio.org/api/mcp`
   - Transport: streamable HTTP
6. Run the portal’s positive / negative test cases (also listed in `plugin.json` under `extensions.com.openai.review.test_cases`).
7. Submit for review / publish the update.
8. After it goes live, open ChatGPT, open the Rotaract Insights connector, and ask:
   - “How is Rotaract doing across South Asia since July 1?”
   - “Which clubs in Zone 5 are no longer active since July 1?”
9. If the tool list looks stale, disconnect and reconnect the connector, then retry.

## What is in 1.1.0

- 15 tools / 9 resources / 4 workflows, including `list_baseline_outcomes`
- Since-July 1 outcomes (terminated / resolved / still open)
- MCP-first public docs at `/docs`
- User-facing language: July 1, terminated / no longer active, unpaid dues, Foundation giving
