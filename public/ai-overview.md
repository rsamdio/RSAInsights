# Rotaract South Asia MDIO Insights

Rotaract Insights (https://insights.rsamdio.org) is the official open analytics platform published by Rotaract South Asia Multi-District Information Organisation (RSAMDIO). It provides membership, unpaid dues, missing officer reports, sponsorship, Interact, and The Rotary Foundation (TRF) intelligence for Rotaract clubs and Rotary districts across South Asia, plus worldwide benchmarks.

## What this site is

- Public dashboard for Rotary International Zones 4, 5, 6, and 7
- Remote Model Context Protocol (MCP) server for AI assistants (primary integration path)
- Setup guide and tool reference at `/docs`
- Listed in the ChatGPT plugin directory and the Claude Connectors directory
- No account required: no login for dashboard or MCP access

## Geographic coverage

- South Asia scope: Zones 4, 5, 6, and 7 across India, Sri Lanka, Nepal, Bangladesh, Bhutan, and Maldives
- South Asia district count in scope: 44 Rotary districts
- Worldwide views cover all global Rotary districts and are labeled separately from South Asia aggregates
- District is the immutable primary key; zones are derived from district mappings

## Snapshot metrics (data as of 16 Oct 2026)

Figures below are South Asia (Zones 4-7) unless noted. Always re-check live MCP tools or the dashboard before citing.

- Active Rotaract clubs: 2,912
- Rotaract members: 62,177
- University-based clubs: 1,556; community-based clubs: 1,355
- Clubs in good financial standing (paid): 1,930
- Clubs in arrears: 982
- Clubs missing current officer reports: 1,016
- Compliant clubs (no arrears and officers reported): 1,630
- Outstanding dues (INR, club-level rounded integers): about ₹10.16 million
- New clubs in the current reporting window: 162
- TRF-contributing clubs: 53; TRF contributions tracked in USD
- Interact clubs in these zones: 9,204 (including suspended counts tracked separately)
- Rotary clubs without a sponsored Rotaract club: 3,434
- Rotary clubs without Interact: 2,939

## How AI agents should use this site

1. Read `/llms.txt` for the curated map, or `/llms-full.txt` for the expanded index.
2. Use `/.well-known/mcp-server.json` for MCP discovery and `/docs` for human setup (Claude, ChatGPT, Cursor, and more).
3. Call MCP tools via `POST /api/mcp` (or the SSE URL) when the user is in an AI assistant. Prefer tools, resources, and prompts over HTML scraping.
4. For dashboard browsing, start at `/`, then `/zone/{4|5|6|7}`, `/district/{districtId}`, `/club/{clubId}`, or `/worldwide`.
5. When quoting numbers, include the data-as-of date and whether the scope is South Asia or worldwide.
6. Do not invent district-to-zone mappings; use MCP responses.

## AI platform listings

- ChatGPT: https://chatgpt.com/plugins/plugin_asdk_app_6ad0c19aaa448191806eefd29e8edec7
- Claude: https://claude.ai/directory/rsainsights
- MCP docs: https://insights.rsamdio.org/docs

## Licensing and trust

- Open data license: ODbL-1.0 (see `/terms`)
- Privacy and telemetry details: `/privacy`
- Publisher: Rotaract South Asia MDIO (https://rsamdio.org)
- Contact: https://insights.rsamdio.org/contact
- Parent movement: Rotary International (https://www.rotary.org)

## Currency and rounding rules

- Outstanding dues are converted from USD to INR using the configured monthly exchange rate and rounded to the nearest integer at the club level before aggregation.
- TRF Foundation contributions remain in USD.
- UI cards for outstanding dues carry an asterisk and footer disclaimer because of integer rounding.

## Key URLs

| Purpose | URL |
|---|---|
| Home | https://insights.rsamdio.org/ |
| Worldwide | https://insights.rsamdio.org/worldwide |
| MCP docs | https://insights.rsamdio.org/docs |
| MCP manifest | https://insights.rsamdio.org/.well-known/mcp-server.json |
| MCP endpoint | https://insights.rsamdio.org/api/mcp |
| llms.txt | https://insights.rsamdio.org/llms.txt |
| Sitemap | https://insights.rsamdio.org/sitemap.xml |
| robots.txt | https://insights.rsamdio.org/robots.txt |
