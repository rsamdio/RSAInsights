# OpenAI Platform Submission Readiness & Verification Package

This document certifies the submission readiness of the **Rotaract Insights** Model Context Protocol (MCP) server for the OpenAI App Directory and ChatGPT.

---

## 1. Application & Plugin Profile
- **Plugin Name:** Rotaract Insights
- **App ID / Package Name:** `app_6abe1e08de148191ba09e8df055ecff5`
- **Developer Name:** Rotaract South Asia MDIO
- **Developer URL:** `https://rsamdio.org`
- **Short Description:** Institutional analytics, compliance tracking, and rankings for Rotaract clubs and Rotary districts across Rotary International Zones 4, 5, 6, and 7.
- **MCP Endpoint URL:** `https://insights.rsamdio.org/api/mcp` (JSON-RPC 2.0 over HTTPS)
- **MCP Documentation:** `https://insights.rsamdio.org/docs`
- **MCP Discovery Manifest:** `https://insights.rsamdio.org/.well-known/mcp-server.json`
- **Discovery Manifest:** `https://insights.rsamdio.org/.well-known/mcp-server.json`
- **Domain Verification Token:** `/.well-known/openai-apps-challenge` (Verified)
- **Protocol Version:** MCP Protocol default `2025-11-25` (dual-era also supports `2026-07-28` and earlier legacy revisions)
- **Privacy Policy:** `https://insights.rsamdio.org/privacy`
- **Terms of Service:** `https://insights.rsamdio.org/terms`
- **Contact Desk:** `https://insights.rsamdio.org/contact`
- **Official Contact Email:** `info@rsamdio.org`
- **Demo Walkthrough Video:** `https://kommodo.ai/recordings/9MjZFB2CtgkObgU2u7WW`

---

## 2. Capability Summary
- **Tools (15):**
  1. `get_summary`: Executive overview plus since-July 1 `baselineCompliance` / `previousOverall`.
  2. `get_leaderboards`: Multi-category rankings (largest clubs, TRF giving, arrears, new clubs, growth).
  3. `get_districts`: District directory with leadership and terminated/resolved counts since July 1.
  4. `get_district_insights`: District dossier with `baselineCompliance` samples.
  5. `get_zone_summary`: Zone summary with previousStats and baselineCompliance.
  6. `search_clubs`: Full-text search and multi-facet filtering across Rotaract clubs.
  7. `get_club_profile`: Complete profile for an individual Rotaract club.
  8. `get_new_clubs`: Newly chartered clubs in the current period.
  9. `find_compliance_risks`: Live risks plus since-July 1 `terminated` / `resolved` / `still_open`.
  10. `find_dual_risk_clubs`: Live dual-risk clubs plus `baselineOutcomes` sibling.
  11. `list_baseline_outcomes`: Dedicated since-July 1 lists (terminated/resolved/still_open).
  12. `get_interact_analytics`: Interact statistics and Rotaract sponsorship connections.
  13. `find_rotary_opportunities`: Rotary clubs lacking Rotaract or Interact sponsorship.
  14. `get_foundation_giving`: The Rotary Foundation contributions from Rotaract clubs.
  15. `get_worldwide_rankings`: Global district and country benchmarks across worldwide districts.
- **Resources (9):**
  `rotaract://summary`, `rotaract://baseline-outcomes`, `rotaract://leaderboards`, `rotaract://new-clubs`, `rotaract://interact`, `rotaract://worldwide`, `rotaract://zones`, `rotaract://districts`, `rotaract://dual-risk`.
- **Prompts (4):**
  `club_rankings_dossier`, `audit_district_compliance`, `sponsorship_opportunity_report`, `zone_performance_comparison`.
- **Package version:** `openai-plugin-package/plugin.json` → `1.1.0` (ZIP: `rotaract-insights.zip`). First upload of this version (1.1.0 was prepared locally but not previously submitted).
- **Submission steps:** see `openai-skills/SUBMISSION-STEPS.md`.

---

## 3. Data Source & Freshness Statement
All data is aggregated directly from official Rotary International (RI) raw club-level reports, including:
- RI Official Roster (`All Rotaract Clubs`)
- RI Semi-Annual Dues Arrears Reports
- Rotary Club Central Officer Reporting Data
- The Rotary Foundation (TRF) Contribution Ledgers
- Interact Club Sponsorship Ledgers

Data is synchronized and refreshed regularly with active timestamp indicators displayed in responses (`dataAsOf`).

---

## 4. Test Verification Suite

### A. Positive Test Cases (5)

#### Test Case 1: Executive Overview
- **Invocation:** `get_summary()`
- **Expected Status:** Success (`isError: false`)
- **Key Validation Points:**
  - Contains `overall` object with `totalClubs` and `totalReportedMembers`.
  - Contains `zonesSummary` array with data for Zones 4, 5, 6, and 7.
  - Contains `dataAsOf` freshness timestamp string.

#### Test Case 2: Multi-Facet Club Search
- **Invocation:** `search_clubs({ country: "Nepal", limit: 5 })`
- **Expected Status:** Success (`isError: false`)
- **Key Validation Points:**
  - Returns `total` matching clubs in Nepal.
  - Returns array of 5 clubs, each with `id`, `name`, `district` (e.g. 3292), and `country: "Nepal"`.

#### Test Case 3: Dual-Risk Compliance Identification
- **Invocation:** `find_dual_risk_clubs({ zone: "5", limit: 3 })`
- **Expected Status:** Success (`isError: false`)
- **Key Validation Points:**
  - Returns clubs in Zone 5 having both overdue financial dues AND missing officer reports.
  - Each item includes `outstandingINR`, `outstandingUSD`, `missingOfficers: true`, and `isAtRisk: true`.

#### Test Case 3b: Terminated Clubs Since July 1
- **Invocation:** `list_baseline_outcomes({ outcome: "terminated", zone: "5", limit: 5 })`
- **Expected Status:** Success (`isError: false`)
- **Key Validation Points:**
  - Returns named clubs with `outcome: "terminated"`.
  - Totals reflect clubs terminated since July 1; termination is not treated as resolution.
  - Distinct from live `at_risk_only` ($75+) results.

#### Test Case 4: Global Benchmark Dual Rankings
- **Invocation:** `get_worldwide_rankings({ type: "district", region: "south_asia", limit: 5 })`
- **Expected Status:** Success (`isError: false`)
- **Key Validation Points:**
  - Returns top South Asian districts with dual rankings:
    - `worldwideRank`: Global ranking among worldwide districts.
    - `southAsiaRank`: Regional ranking within South Asia.
    - `memberGrowthPct` and `netMemberChange`.

#### Test Case 5: Universal Club Profile Lookup
- **Invocation:** `get_club_profile({ clubId: "8824847" })`
- **Expected Status:** Success (`isError: false`)
- **Key Validation Points:**
  - Returns exact club details: `name`, `district`, `zone`, `members`, `isArrears`, `outstanding`, `trfTotal`.
  - Includes sponsored Interact clubs array and sponsor Rotary club name.

---

### B. Negative Test Cases (3)

#### Test Case 1: Non-Existent Club Lookup
- **Invocation:** `get_club_profile({ clubId: "9999999" })`
- **Expected Status:** Error response (`isError: true`)
- **Expected Response Body:**
  ```json
  {
    "error": "Club '9999999' not found."
  }
  ```

#### Test Case 2: Invalid Zone Range
- **Invocation:** `get_zone_summary({ zone: "8" })`
- **Expected Status:** Error response (`isError: true`)
- **Expected Response Body:**
  ```json
  {
    "error": "Zone '8' not found. Supported zones: Zone 4, Zone 5, Zone 6, Zone 7."
  }
  ```

#### Test Case 3: Deprecated Parameter Guard
- **Invocation:** `find_compliance_risks({ riskType: "dual_risk" })`
- **Expected Status:** Error response (`isError: true`)
- **Expected Response Body:**
  ```json
  {
    "error": "The 'dual_risk'/'both' riskType has been separated into its own specialized tool. Please use find_dual_risk_clubs instead to query clubs with both financial arrears and missing officer reports."
  }
  ```

---

## 5. Security, Consequentiality & Pre-Approval
All endpoints and tools are strictly read-only:
- `x-openai-isConsequential: false` is defined on all API endpoints.
- `x-ms-require-user-confirmation: false` is configured for platform auto-invocation.
- `readOnlyHint: true` is set on all MCP tool annotations.
- No write, delete, update, or payment operations are exposed.
