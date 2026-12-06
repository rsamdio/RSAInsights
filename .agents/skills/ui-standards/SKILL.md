---
name: ui-standards
description: >-
  Use this skill when building or editing UI components, tables, charts, navigation links, badges, or compliance text in the Rotaract South Asia Analytics Dashboard.
---

# UI, Table & Terminology Standards

This skill defines the design, terminology, and component patterns for the Rotaract South Asia Analytics Dashboard.

## User-Facing Language (Required)

Write for general Rotaract and Rotary users, not internal analysts.

- Say **July 1** (not "July baseline" / "baseline").
- Say **terminated** / **no longer active** (not "left the roster" / "leavers").
- Prefer **unpaid dues** in labels; "Clubs in Arrears" may remain as a familiar RI tab name.
- Prefer **clubs missing officer reports** (not bare "Officers" or "Unreported Officers").
- Prefer **at risk of termination** for US$75+ unpaid dues (not vague "Subject to Termination" alone).
- Prefer **overview** / **key metrics** (not "KPI" / "macro").
- Prefer **club type** (not "base type" in user labels; "Club Base" data field may remain).
- Prefer **Foundation giving** alongside or instead of dense "TRF" when space allows.
- Prefer **without** over **w/o**.
- Prefer **Rotary sponsorship of Rotaract** over "integration" / "penetration".
- Prefer **Interact clubs and sponsors** over "Interact Ecosystem".
- Prefer **Issue on July 1** over "Cohort"; display values: `Unpaid dues` / `Missing officer reports` / `Unpaid dues and missing officer reports` / `Neither unpaid dues nor missing officer report on July 1`. Never say "Both issues" or bare "Neither issue recorded".
- Avoid "dossier", "cohort", "non-compliance", and "deep-dive" in UI copy.

## Terminology & Column Standards

- **Club Base Types:**
  - Table column header: `"Club Type"` across summary and drilldown tables (data field may still be Club Base).
  - Club profile page: `"Rotaract Club Base"` with labels `"🏛️ University Based"` and `"👥 Community Based"`.
- **District Summary Table Columns:**
  - Column headers: `"Clubs"`, `"Members"`, `"Avg. Members/Club"`, `"Rotary Clubs"`, `"Rotary without Rotaract"`, `"Interact Clubs"`, `"Rotary without Interact"`, `"Unpaid Dues (₹)*"`, `"Clubs with Unpaid Dues"`, `"Missing Officer Reports"`, `"Foundation Giving (USD)"`, `"Action"`.
  - `"Avg. Members/Club"` must be formatted to 2 decimal places (e.g. `15.65`, `50.82`).
  - `"Unpaid Dues (₹)*"` and MetricCard `"Unpaid Dues*"` must carry an asterisk (`*`) to denote whole-number integer conversion and rounding at the club level, annotated with the footer disclaimer.
  - Compliance comparison cards (`"Clubs in Arrears"`, `"Clubs Missing Officer Reports"`): show `N clubs (X%)` plus since-July 1 breakdown with green `resolved` (still-active clubs that cleared the issue) and red `terminated` (no longer active for any reason). Termination is never treated as resolution.
- **Club Drilldown & Directory Table Columns:**
  - Drilldown tables listing individual **active** Rotaract clubs must include a `"Sponsor Clubs"` column displaying the sponsoring Rotary or Rotaract club names and exporting cleanly to CSV.
  - `"Clubs in Arrears"` table must include `"Affected Members"` displaying billable member count recorded for each club in arrears.
  - `"Terminated Clubs"` tab: Clubs terminated since July 1 (any reason). Deduped by club id with columns including `Club ID`, Issue on July 1 (`Unpaid dues`, `Missing officer reports`, `Unpaid dues and missing officer reports`, or `Neither unpaid dues nor missing officer report on July 1`), and Members on July 1 when available. Do **not** include `"Sponsor Clubs"` (July source files and current master do not retain sponsor mapping for terminated clubs). Termination is never treated as resolution. Show Club ID as text; no club profile Action link (club is no longer active).
  - Club Directory: include Members on July 1, Member Change vs July 1, and Member Change (%) vs July 1.
  - Club profile Reported Members MetricCard: show growth abs/% vs July 1.
  - Top Charts / ClubLeaderboards: Fastest Growing Clubs (membership % vs July 1; includes only clubs that had members on July 1).
- **Sponsorship & Youth Service:**
  - Dedicated drilldown tabs: `"Rotary without Rotaract"` and `"Rotary without Interact"`.
  - Terminology: Always use `"Sponsor Clubs"` (or `"Sponsor Club(s)"`) to reflect Rotaract, Rotary, and joint sponsorships.
  - Worldwide statistics: `"Total Interact Clubs"` metric card and global leaderboards.
  - Executive, Zone & District pages: `"Interact Clubs and Sponsors"` 4-card metric grid.
- **Action Links & Navigation:**
  - Use `"Explore →"` for Zone, District, and Worldwide navigation links.
  - Use `"View Report →"` for individual club profile links (`/club/[clubId]`).
  - Section titles: `"Overview"`, `"Dues and Officer Reporting"`, `"Explore by Zone"`, `"District and Club Tables"`.

## Compliance Text Standards

- **Good Standing:**
  > *"Club officer reporting is up to date and there are no unpaid dues recorded for this club."*
- **Missing Officers:**
  > *"Current Club officers have not been reported on MyRotary. The Club President, with the help of the District Rotaract Representative (DRR) or the Sponsor Club(s), must update officer details on MyRotary immediately to maintain active communication with RI."*
- **At risk of termination:** Reference the **US$75** unpaid-dues threshold (do not hardcode a stale INR amount).

## Data Freshness Indicators

- **Global Header Badge:** `● Data as of: [Date]` frosted pill badge beside the logo/title in `app/layout.js`.
- **Global Footer Notice:** `Data Source: Rotary International • Last Updated: [Date]` in `components/ui/Footer.js`.

## Metadata & OpenGraph Title Standards

- **Title Template:** `%s | Insights | Rotaract South Asia MDIO` (defined in `app/layout.js`).
- **Home Page (`/`):** `Insights | Rotaract South Asia MDIO`
- **Zone Drilldown (`/zone/[zoneId]`):** `Zone {{Number}} | Insights | Rotaract South Asia MDIO` (e.g. `Zone 4 | Insights | Rotaract South Asia MDIO`)
- **District Drilldown (`/district/[districtId]`):** `District {{Number}} | Insights | Rotaract South Asia MDIO` (e.g. `District 3011 | Insights | Rotaract South Asia MDIO`)
- **Club Drilldown (`/club/[clubId]`):** `Rotaract Club of {{Club Name}} ({{Club ID}}) | Insights | Rotaract South Asia MDIO`
- **Worldwide Statistics (`/worldwide`):** `Worldwide Statistics | Insights | Rotaract South Asia MDIO`

## Styling & Theme

- **Palette:** Primary Blue (`#0f4c81`), Green (`#1e8e3e`), Red (`#d93025`), Warning Amber (`#b06000`), Background (`#f8fafc`).
- **Mobile First:** Multi-column grids must collapse to a single column (`1fr`) under `@media (max-width: 768px)`.
- **Glassmorphism:** Rounded borders (`10px` to `12px`), subtle box shadows, and frosted badges (`backdrop-filter: blur(8px)`).
- **Typography Rule:** Never use long em dashes (Unicode \u2014). Use colons, hyphens, commas, or parentheses.
