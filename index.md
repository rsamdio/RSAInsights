# Repository Index: Rotaract South Asia Analytics Dashboard

This index is the primary navigation layer for AI coding agents. It provides a direct, machine-optimized map of the repository's architecture, module authority, data pipelines, routes, invariants, and workflows.

---

## 1. System Overview & Tech Stack

| Component | Technology | Source of Truth / Configuration |
|---|---|---|
| Framework | Next.js 16.3.6 (App Router) | [package.json](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/package.json), [next.config.mjs](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/next.config.mjs) |
| UI Library | React 19.3.0 | [package.json](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/package.json) |
| Styling | 100% Vanilla CSS (No Tailwind) | [app/globals.css](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/app/globals.css) |
| Charts | Chart.js 4.5.1 + react-chartjs-2 5.3.1 | [components/charts/](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/components/charts) |
| Data Tables | TanStack Table 8.21.3 | [components/tables/](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/components/tables) |
| Animations | Zero-Runtime Vanilla CSS Keyframes | [app/globals.css](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/app/globals.css) |
| Typography | Google Font: Inter (self-hosted) | [app/layout.js](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/app/layout.js) |
| Analytics | Google Analytics (gtag.js: G-M9RZK0CBT5) | [components/ui/Analytics.js](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/components/ui/Analytics.js) |
| ETL & Parser | SheetJS (xlsx 0.18.5) | [scripts/generate_dashboard_data.js](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/scripts/generate_dashboard_data.js) |

---

## 2. Directory & Module Authority Map

| Directory / File | Authority & Responsibility | Primary Read Before Modifying |
|---|---|---|
| `app/layout.js` | Root layout, metadata templates, JSON-LD schemas, GA scripts, header & footer | UI / SEO tasks |
| `app/page.js` | Executive Dashboard: multi-select filters, KPIs, demographic charts, leaderboards, global tables | Root UI / Filter tasks |
| `app/zone/[zoneId]/page.js` | Granular Zone Drilldown: zone KPIs, district comparisons, demographic charts | Zone-level tasks |
| `app/district/[districtId]/page.js` | District Deep Dive: district summary, club issues, officer roster, leaderboards | District-level tasks |
| `app/club/[clubId]/page.js` | Universal Club Report: 2,820+ club profiles, TRF details, compliance action center | Club-level tasks |
| `app/worldwide/page.js` | Worldwide Statistics: global club/member leaderboards, country rankings, baseline deltas | Global / Country stats |
| `app/api/filters/route.js` | Server route providing dynamic filter options (cached 1d, stale 7d) | Filter backend tasks |
| `app/api/v1/` | Public REST API endpoints (summary, zones, districts, clubs, compliance including unified + baseline-outcomes, opportunities, TRF, leaderboards, interact, worldwide) | REST API tasks |
| `app/api/mcp/route.js` | Dual-era HTTP MCP endpoint (default `2025-11-25`, full `2026-07-28` when requested) with SSE probe; answers `resources/templates/list` with an empty list; legacy ping only (modern ping returns `-32601`) | Remote MCP tasks |
| `app/sse/route.js`, `app/api/sse/route.js`, `app/mcp/route.js`, `app/messages/route.js` | Dedicated MCP transports (SSE stream, Streamable HTTP, message ingress) for OpenAI/ChatGPT probes | MCP transport endpoints |
| `lib/mcp/sse.js` | MCP version policy hub (default `2025-11-25`, modern `2026-07-28`), dual-era result shaping, CORS, SSE stream/session memory | MCP protocol / SSE tasks |
| `app/docs/page.js` & `components/docs/DocsClient.js` | MCP-first public documentation (setup, tools, FAQ). Do not add `public/docs.html` (Netlify Pretty URLs would shadow `/docs`) | MCP Docs tasks |
| `app/privacy/page.js` | Privacy policy: data handling, telemetry, MCP AI processing, zero-account architecture | Legal / Privacy tasks |
| `app/terms/page.js` | Terms of service: ODbL open data license, permitted use, currency rounding, disclaimer | Legal / Terms tasks |
| `app/contact/page.js` | Official contact desk: directory emails, response SLAs, and developer resources | Contact & Inquiries tasks |
| `public/openapi.json` | OpenAPI 3.1.0 specification covering all REST endpoints | API Spec tasks |
| `lib/services/analyticsService.js` | Unified query, search, filtering, and pagination service layer | Service layer tasks |
| `lib/mcp/tools.js` | MCP tool schemas (15 tools, 9 resources, 4 prompts) and execution dispatcher | MCP Tool definitions |
| `scripts/mcp_server.js` | Standalone stdio MCP server for Cursor, Claude Desktop, Antigravity (`npm run mcp`); SDK protocol `2025-11-25`; registers empty `resources/templates/list`; auto-loads `.env.local` | Stdio MCP tasks |
| `lib/telemetry/axiom.js` | Axiom telemetry client: non-blocking ingest, `flushTelemetry(800)`, dual-era MCP fields (`protocolVersion`, `protocolEra`, `negotiationOutcome`, `resultType`), dual metrics | Telemetry / Observability tasks |
| `app/globals.css` | Global styles, CSS variables, glassmorphism card classes, mobile breakpoints | Styling / Theme tasks |
| `lib/api.js` | Data Access Layer: file reader with mtime cache (`global.apiCache`), O(1) `getClubMap()` | Data querying / Helpers |
| `scripts/generate_dashboard_data.js` | Master ETL pipeline: parses Excel/CSV files, computes rollups & deltas, writes JSON/CSV to `data/` | ETL / Master data tasks |
| `scripts/validate_harness.js` | Agent harness validator: checks file references, data files, forbidden em dashes | Harness maintenance |
| `scripts/verify_production.mjs` | Automated smoke & integration test suite verifying local or production endpoints | Production / Integration testing |
| `scripts/deep_test_suite.mjs` | Exhaustive MCP tool + REST regression suite (structural census checks) | Deep integration testing |
| `scripts/extreme_qa_suite.mjs` | Extreme edge-case matrix: all tools/resources/prompts, REST, parity, high load (`npm run qa:extreme`) | Pre-deploy hard QA |
| `proxy.js` | Next.js 16 host proxy middleware redirecting legacy and Netlify subdomains to primary domain | Routing / Middleware tasks |
| `netlify.toml` & `public/_redirects` | Netlify edge routing, 301 force domain redirects (`zone45678analysis.netlify.app` to canonical) | Netlify deployment / Hosting |
| `public/.well-known/mcp-server.json` | MCP server discovery manifest for platform integration and auto-discovery | MCP discovery |
| `public/.well-known/openai-apps-challenge` & `app/.well-known/` | Domain ownership challenge verification endpoint for OpenAI App Directory submission | OpenAI verification |
| `openai-skills/` | Pre-packaged OpenAI agent skills (compliance audit, sponsorship pipeline, worldwide benchmark, south asia overview) | OpenAI skill packaging |
| `claude-connector-submission/` | Anthropic Claude Connectors Directory submission package, step-by-step wizard guides, tools reference, and review notes | Claude connector submission |
| `fulldata/` | Raw active master Excel workbooks (`MasterData.xlsx`) | Raw master data inputs |
| `basedata/` | Historical baselines (`1july.csv`, `1julyCountries.csv`, `1julyClubs.csv`, July arrears/officers xlsx, `Zone45678 - 9July2026.xlsx`) | Baseline references |
| `data/` | Pre-aggregated JSON and CSV files consumed by `lib/api.js` | Generated data artifacts |
| `components/tables/` | TanStack DataTables (`DataTable.js`, `GlobalTables.js`, `DistrictTable.js`) | Table UI & CSV export |
| `components/charts/` | Chart.js wrappers (`BarChart.js`, `DoughnutChart.js`) | Chart visualizations |
| `components/sections/` | Server & client leaderboard sections (`TopChartsSection.js`, `ClubLeaderboardsSection.js`, `WorldwideLeaderboardsSection.js`, `WorldwideClubLeaderboards.js`) | Leaderboard logic |
| `components/ui/` | UI primitives (`HeaderFilters.js`, `MetricCard.js`, `Tabs.js`, `Footer.js`, `Analytics.js`) | Reusable UI controls |
| `components/seo/` | JSON-LD schema builder (`JsonLd.js`) | Structured data / SEO |
| `public/llms.txt`, `public/llms-full.txt`, `public/ai-overview.md` | LLM / GEO / AIO discovery files (llmstxt.org v2) for agents and answer engines | AI SEO / agent routing |
| `app/robots.js`, `app/sitemap.js` | Crawler policy (incl. major AI bots) and URL inventory including discovery files | Search + AI crawl tasks |

---

## 3. Data Pipeline & Flow

```
[fulldata/MasterData.xlsx] + [basedata/1july.csv, 1julyCountries.csv, 1julyClubs.csv]
                         │
                         ▼
        [scripts/generate_dashboard_data.js]
        - Filters to Zones 4, 5, 6, 7
        - Converts dues to INR rounded to nearest integer
        - Aggregates raw club records (arrears, officers, TRF)
        - Computes baseline deltas & rollups
                         │
                         ▼
                     [data/]
        - metadata.json (release date & rates) - all_clubs.json (2,820+ clubs)
        - dashboard_summary.json  - arrears.json & no_officers.json
        - baseline_compliance_outcomes.json (full-roster terminated + arrears/officer resolved/still_open; Cohort Other)
        - all_clubs.json (includes previousMembers / memberGrowthAbs / memberGrowthPct)
        - zone_summary.json       - worldwide_clubs.json (9,820+ clubs)
        - worldwide_summary.json  - trf_contributions.json
        - unified_issues.json     - new_clubs.json (+ CSV equivalents)
        - district_officers.json
                         │
                         ▼
                    [lib/api.js]
        - Reads files into mtime-cached `global.apiCache`
        - O(1) hash map lookups via `getClubMap()`
                         │
                         ▼
      [Next.js App Router Server Components & API]
```

---

## 4. Key Development & Verification Commands

```bash
# Run local development server (http://localhost:3000)
npm run dev

# Run master data generation / ETL pipeline
npm run generate-data

# Update data release date everywhere (single source of truth)
npm run set-date "30 Sep 2026"

# Run full harness verification (file links, data integrity, no-em-dash check)
npm run validate-harness

# Run automated smoke and production verification test suite
node scripts/verify_production.mjs https://insights.rsamdio.org

# Deep MCP/REST regression suite
node scripts/deep_test_suite.mjs http://localhost:3010

# Extreme edge-case + high-load QA (optional LOAD_CONCURRENCY / LOAD_ROUNDS)
npm run qa:extreme -- http://localhost:3010

# Run Model Context Protocol (MCP) server on stdio
npm run mcp

# Build for production
npm run build

# Start production server
npm run start
```

---

## 5. Authority & Precedence Hierarchy

When information sources conflict, agents must follow this strict precedence:

1. **Current Source Code & Configuration** (Executable implementation)
2. **Executable Behavior & Automated Verification** (`npm run validate-harness`, `npm run build`)
3. **Explicit Repository Invariants & Rules** (Documented in `AGENTS.md` and `index.md`)
4. **Generated Data Payloads** (`data/*.json`, `data/*.csv`)
5. **Domain Skills & Architecture Guides** (`.agents/skills/`)
6. **General Documentation** (`README.md`, comments)
7. **Agent Assumptions** (Lowest priority: must verify against code)

---

## 6. Critical Project Invariants & Guardrails

1. **District as Primary Key:** Districts serve as the immutable primary key. Zones are dynamically mapped from district mappings (`districtToZone[dist]`). Never hardcode static zone-district associations.
2. **Raw Sheet Prioritization:** Critical compliance metrics (arrears, dues, missing officers) are aggregated from raw club-level sheets (`All Rotaract Clubs`, `Rotaract clubs in arrears`, `No Rotaract club officers`), never from summary sheets.
2b. **Baseline Compliance Cohort:** July 1 arrears / missing-officer deltas intersect the July 1 issue list with today's active Rotaract clubs only. Terminated clubs (no longer active for any reason) are excluded; termination is not treated as resolving the issue.
2c. **Full-Roster Terminations + Club Growth:** `basedata/1julyClubs.csv` is the July club universe. `uniqueTerminatedClubs` = July IDs not in today's Active roster (Cohort Other when no July arrears/officer issue). Active clubs get `previousMembers` / `memberGrowthAbs` / `memberGrowthPct`.
3. **Geographic Scoping & Dual Ranking:**
   - South Asia is strictly RI Zones 4, 5, 6, and 7 (44 districts across India, Sri Lanka, and Nepal).
   - Non-South Asian districts (e.g. 9510, 9560, 9620, 9675) are strictly excluded from South Asia aggregations.
   - Worldwide queries cover all 599 global districts across 34 RI zones.
   - Every district record carries dual rankings: `rank` (position within the requested scope/region) and `worldwideRank` (immutable position across all 599 global districts).
4. **Currency Calculation & Rounding:**
   - Dues converted from USD to INR at `CURRENT_EXCHANGE_RATE` (default: 95 INR/USD) and rounded to the nearest integer at the club level (`Math.round(amtUSD * RATE)`).
   - TRF Foundation contributions are tracked globally in USD ($).
   - Dues metric cards must carry an asterisk (`Outstanding Dues*`) with the footnote disclaimer in `Footer.js`.
5. **Styling & CSS Invariants:** Pure Vanilla CSS in `app/globals.css`. Never introduce Tailwind CSS. Glassmorphism cards, CSS variables, mobile-first responsive styles (`@media (max-width: 768px)`).
6. **Async Route Params:** In Next.js App Router, `params` and `searchParams` are Promises (`const { zoneId } = await params;`).
7. **O(1) Hash Map Lookups:** Use `getClubMap()` in `lib/api.js` for instant club lookups on `/club/[clubId]`. Never scan `all_clubs.json` linearly for single club queries.
8. **Tab-on-Demand Data Loading:** `GlobalTables.js` fetches secondary tabs on demand via `/api/table-data/[tab]` with in-memory caching, keeping initial HTML payloads under 600 KB (down from 5.8 MB).
9. **Strict No-Em-Dash Rule:** Never use long em dashes (Unicode \u2014) anywhere in agent-generated content, documentation, comments, commit messages, or UI copy. Use hyphens (`-`), colons (`:`), commas (`,`), or parentheses.
10. **Axiom Serverless Observability Guarantee:** Route handlers and MCP endpoints must await `flushTelemetry(800)` before serverless responses terminate to prevent AWS Lambda / Netlify execution freeze from severing unawaited telemetry dispatches. Local stdio MCP sessions auto-load `.env.local` for zero-configuration developer tracing. Cost tier strictly maintained at $0.00 / month.

---

## 7. Domain Skills & Workflows Directory

Load domain-specific skills only when working on related tasks:

| Skill | Path | When to Load |
|---|---|---|
| `data-pipeline` | [.agents/skills/data-pipeline/SKILL.md](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/.agents/skills/data-pipeline/SKILL.md) | Updating master data, adjusting exchange rates, parsing Excel sheets, debugging aggregation |
| `ui-standards` | [.agents/skills/ui-standards/SKILL.md](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/.agents/skills/ui-standards/SKILL.md) | Editing UI components, tables, charts, badges, compliance copy, metadata templates |
| `performance-optimization` | [.agents/skills/performance-optimization/SKILL.md](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/.agents/skills/performance-optimization/SKILL.md) | Table payload trimming, lazy tab rendering, font optimization, GA route tracking |
| `agent-maintenance` | [.agents/skills/agent-maintenance/SKILL.md](file:///Users/zeospec/Dev/Code/rotaractsouthasiadata/.agents/skills/agent-maintenance/SKILL.md) | Validating harness integrity, checking documentation freshness, detecting drift, updating index |

---

## 8. Agent Task Checklist

Before completing any task in this repository, verify:
- [ ] Code follows all project invariants listed above.
- [ ] No long em dashes (Unicode \u2014) exist in any modified or created files.
- [ ] `npm run validate-harness` passes with 0 errors.
- [ ] `npm run build` compiles cleanly without Next.js warnings or type errors.
