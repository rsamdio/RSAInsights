# Rotaract Insights: Claude Connector Tools Reference

The **Rotaract Insights** MCP server exposes 15 read-only analytical tools. All tools include human-readable execution titles (`title`), risk annotations (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`), and explicit JSON schemas.

**Outcomes since July 1:** `terminated` means a club is no longer active for any reason (July 1 club list minus today active). Cohort may be Arrears, Missing Officers, Both, or Other (no July 1 arrears/officer issue). Termination is never counted as resolution. Prefer `list_baseline_outcomes` for terminated/resolved/still_open lists. Club profiles and `clubs_by_member_growth` expose membership growth vs July 1. When speaking to users, say "July 1" and "terminated / no longer active".

---

## Complete Tools Catalog

### 1. `get_summary`
- **Execution Title:** South Asia Overview
- **Description:** Get the top-level Rotaract overview for South Asia (RI Zones 4, 5, 6, 7 combined) or scoped to a single zone. Returns: total clubs, reported members, unpaid dues in both INR and USD, clubs missing officer reports, TRF giving totals, new charters this period, and university vs community club breakdown.
- **Parameters:**
  - `zone` (string, optional): e.g. `"Zone 5"` or `"5"`.
- **Annotations:** `readOnlyHint: true`, `idempotentHint: true`, `destructiveHint: false`.

---

### 2. `get_leaderboards`
- **Execution Title:** Club and District Rankings
- **Description:** Get ranked top-N lists for clubs and districts in South Asia. Includes `clubs_by_member_growth` (membership % vs July 1, South Asia only).
- **Parameters:**
  - `category` (string, optional): `"all"`, `"largest_clubs"`, `"clubs_by_member_growth"`, `"community_clubs"`, `"university_clubs"`, `"trf_giving"`, `"highest_arrears"`, `"at_risk_clubs"`, `"districts_by_clubs"`, `"districts_by_members"`, `"districts_by_trf"`, `"districts_by_arrears"`, `"districts_by_no_officers"`, `"districts_by_growth"`, `"districts_by_member_growth"`, `"new_clubs"`.
  - `scope` (string, optional): `"south_asia"` (default) or `"worldwide"`.
  - `limit` (integer, optional): default `10`.

---

### 3. `get_districts`
- **Execution Title:** District Directory & Contacts
- **Description:** List Rotary districts in South Asia with key metrics, leadership contacts (DG, DRR, DRC), financial health, TRF contributions, and growth. Filter by zone (4, 5, 6, or 7) or country (India, Nepal, Sri Lanka). Sort by members, totalClubs, arrearsClubs, outstanding, trf, newClubs, interactGrowth, or noOfficers.
- **Parameters:**
  - `zone` (string, optional): e.g. `"Zone 5"`.
  - `country` (string, optional): `"India"`, `"Nepal"`, or `"Sri Lanka"`.
  - `sortBy` (string, optional): e.g. `"members"`, `"totalClubs"`, `"arrearsClubs"`.
  - `sortOrder` (string, optional): `"asc"` or `"desc"`.

---

### 4. `search_clubs`
- **Execution Title:** Search & Filter Rotaract Clubs
- **Description:** Search, filter, and paginate South Asia Rotaract clubs. Each club includes `previousMembers`, `memberGrowthAbs`, and `memberGrowthPct` vs July 1. Sort by `member_growth_pct` / `member_growth_abs` for growth rankings.
- **Parameters:**
  - `query` (string, optional): Search keyword.
  - `district` (string, optional): e.g. `"3000"`.
  - `zone` (string, optional): e.g. `"5"`.
  - `country` (string, optional): `"India"`, `"Nepal"`, `"Sri Lanka"`.
  - `base` (string, optional): `"Community"` or `"University"`.
  - `isArrears` (boolean, optional).
  - `isAtRisk` (boolean, optional).
  - `isNoOfficers` (boolean, optional).
  - `sponsorsInteract` (boolean, optional).
  - `sortBy` (string, optional): includes `"member_growth_pct"`, `"member_growth_abs"`.
  - `limit` (integer, optional): `1-100`, default `25`.
  - `offset` (integer, optional): default `0`.

---

### 5. `get_new_clubs`
- **Execution Title:** Newly Chartered Clubs Directory
- **Description:** Get newly chartered Rotaract clubs in South Asia during the current period. Shows charter date, member count at chartering, and sponsor Rotary club for each.
- **Parameters:**
  - `district` (string, optional).
  - `zone` (string, optional).
  - `country` (string, optional).
  - `base` (string, optional).
  - `sortBy` (string, optional): `"charterDate"`, `"members"`, `"name"`.
  - `sortOrder` (string, optional): `"asc"` or `"desc"`.
  - `limit` (integer, optional): default `25`.

---

### 6. `get_club_profile`
- **Execution Title:** Club Profile
- **Description:** Get the full profile for one specific Rotaract club. Returns membership, July 1 `previousMembers` / `memberGrowthAbs` / `memberGrowthPct`, compliance, dues, TRF, Interact sponsorships, and district leadership.
- **Parameters:**
  - `clubId` (string, required): e.g. `"8824847"` or club name.

---

### 7. `get_district_insights`
- **Execution Title:** District Performance Insights
- **Description:** Get full analytics for ONE specific Rotary district. Returns total clubs, members, arrears count and outstanding INR/USD, missing officers count, TRF contributions, new clubs, and average club size. Includes leadership contacts (DG, DRR, DRC) and pre-computed top-5 club leaderboards.
- **Parameters:**
  - `district` (string, required): e.g. `"3000"`, `"3191"`.

---

### 8. `get_zone_summary`
- **Execution Title:** Zone Performance Summary
- **Description:** Get comprehensive analytics for one entire RI Zone (Zone 4, 5, 6, or 7). Returns zone metrics, growth vs July 1, intra-zone district leaderboards, and top 10 largest clubs within the zone.
- **Parameters:**
  - `zone` (string, required): `"4"`, `"5"`, `"6"`, or `"7"`.

---

### 9. `find_compliance_risks`
- **Execution Title:** Club Issues and Outcomes
- **Description:** Find clubs by current risk or outcome since July 1. Current: arrears, missing_officers, at_risk_only, dual_risk. Since July 1: terminated, resolved, still_open. Prefer `list_baseline_outcomes` for dedicated since-July 1 lists.
- **Parameters:**
  - `riskType` (string, required): `"arrears"`, `"missing_officers"`, `"at_risk_only"`, `"dual_risk"`, `"terminated"`, `"resolved"`, or `"still_open"`.
  - `cohort` (string, optional): `"arrears"`, `"missing_officers"`, `"both"`, or `"other"` for since-July 1 riskTypes.
  - `district` (string, optional).
  - `zone` (string, optional).
  - `country` (string, optional).
  - `minOutstanding` (number, optional).
  - `limit` (integer, optional): default `25`.

---

### 10. `find_dual_risk_clubs`
- **Execution Title:** Clubs with Unpaid Dues and Missing Officer Reports
- **Description:** Find currently active Rotaract clubs that simultaneously have BOTH unpaid dues AND missing officer reports. Also returns since-July 1 terminated/resolved sibling payload. For clubs terminated since July 1 use `list_baseline_outcomes`.
- **Parameters:**
  - `district` (string, optional).
  - `zone` (string, optional).
  - `country` (string, optional).
  - `minOutstanding` (number, optional).
  - `sortBy` (string, optional): `"outstanding"`, `"name"`, `"district"`.
  - `limit` (integer, optional): default `25`.

---

### 11. `list_baseline_outcomes`
- **Execution Title:** Club Outcomes Since July 1
- **Description:** List clubs by outcome since July 1. Use for "terminated since July 1" (any reason including neither issue recorded), resolved clearances, or still_open. Mirrors REST `/api/v1/compliance/baseline-outcomes`.
- **Parameters:**
  - `outcome` (string, optional): `"terminated"` (default; no longer active for any reason), `"resolved"`, `"still_open"`.
  - `cohort` (string, optional): `"arrears"`, `"missing_officers"`, `"both"`, or `"other"` (neither unpaid dues nor missing officers recorded on July 1).
  - `district` / `zone` / `country` / `base` (optional filters).
  - `dedupe` (boolean, optional): default true for terminated.
  - `limit` / `offset` (optional pagination).

---

### 12. `get_interact_analytics`
- **Execution Title:** Interact Club Analytics & Demographics
- **Description:** Get Interact club statistics for South Asia: total Interact clubs, active vs suspended counts, and Interact clubs directly sponsored by Rotaract clubs. Returns zone and district breakdowns.
- **Parameters:**
  - `district` (string, optional).
  - `zone` (string, optional).
  - `country` (string, optional).
  - `base` (string, optional).

---

### 13. `find_rotary_opportunities`
- **Execution Title:** Rotary Club Sponsorship Opportunities
- **Description:** Identify Rotary clubs in South Asia that have NOT yet sponsored a Rotaract or Interact club - strategic extension targets for District Governors and Youth Service chairs.
- **Parameters:**
  - `opportunityType` (string, required): `"no_rotaract"` or `"no_interact"`.
  - `district` (string, optional).
  - `zone` (string, optional).
  - `sortBy` (string, optional): `"district"`, `"name"`, `"zone"`, `"members"`.
  - `limit` (integer, optional): default `25`.

---

### 14. `get_foundation_giving`
- **Execution Title:** The Rotary Foundation Giving
- **Description:** Get The Rotary Foundation (TRF) contribution records from Rotaract clubs in South Asia. Breaks down giving into Annual Fund, PolioPlus, and Other designations per club.
- **Parameters:**
  - `district` (string, optional).
  - `zone` (string, optional).
  - `country` (string, optional).
  - `base` (string, optional).
  - `sortBy` (string, optional): `"total"`, `"annual"`, `"polio"`.
  - `limit` (integer, optional): default `25`.

---

### 15. `get_worldwide_rankings`
- **Execution Title:** Worldwide Growth & Benchmarks
- **Description:** Get global Rotaract statistics across worldwide districts, countries, and clubs. Benchmarks South Asian districts against global peers with dual rankings (worldwideRank and southAsiaRank).
- **Parameters:**
  - `type` (string, required): `"all"`, `"summary"`, `"country"`, `"district"`, `"interact"`, `"new_clubs"`, `"clubs"`.
  - `base` (string, optional): `"all"`, `"community"`, `"university"`.
  - `country` (string, optional).
  - `district` (string, optional).
  - `region` (string, optional): `"all"` or `"south_asia"`.
  - `limit` (integer, optional): default `25`.
