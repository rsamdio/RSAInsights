---
name: data-pipeline
description: >-
  Use this skill when importing raw master Excel files, updating master data, configuring baselines, setting DATA_AS_OF_DATE, running the data generator script, or debugging data aggregation.
---

# Data Pipeline & ETL Workflow

This skill guides the data ingestion, aggregation, and export pipeline for the Rotaract South Asia Analytics Dashboard.

## Data Sources & File Mapping

1. **Active Master Data:** `fulldata/MasterData.xlsx`
   - Sheets parsed: `Zone45678`, `All Rotaract Clubs`, `All Interact Clubs`, `Rotary Club Details`, `Rotaract by Country`, `Rotaract by District`, `Interact by District`, `Rotaract by Zone`, `No Rotaract club officers`, `Arrears`, `NewClubs`, `NewClubsByCountry`, `NewClubsByZone`, `NewClubsByDistrict`, `ClubsTRFContribution`, `District Officers_Simplified`, `District Officers`, `ZoneStructure`, `ZoneStructure_Future`.
2. **Historical Baseline Files:**
   - `basedata/1july.csv`: District-level Interact baseline for calculating growth.
   - `basedata/1julyCountries.csv`: Country-level Rotaract & Interact baseline (`Country,Clubs,Members,InteractClubs`).
   - `basedata/1julyClubs.csv`: Club-level July roster (`Zone,District,Club ID,Club Name,Members`) for full-roster terminations and per-club membership growth.
   - `basedata/Zone45678 - 9July2026.xlsx`: Zone 4 to 7 baseline for deltas.
3. **Generated Data Payloads (`data/`):**
   - `data/dashboard_summary.json` & `data/worldwide_summary.json`: Top-level pre-aggregated metrics.
   - `data/all_clubs.json`: Master roster for all 2,820+ South Asian clubs (includes `previousMembers`, `memberGrowthAbs`, `memberGrowthPct`).
   - `data/rotary_no_sponsor.json` & `data/rotary_no_interact.json`: Rotary clubs without Rotaract / Interact sponsorship.
   - `data/arrears.json` & `data/no_officers.json`: Compliance records.
  - `data/baseline_compliance_outcomes.json`: Club-level outcomes `terminated` | `resolved` | `still_open`. Terminated = July club roster minus today active (cohorts `arrears`, `missing_officers`, `other`). Resolved/still_open are arrears/officer compliance-cohort only.
   - `data/trf_contributions.json` & `data/new_clubs.json`: TRF and new club records.
   - `data/district_officers.json` & `data/zone_summary.json`: Officer & district summaries.
   - Matching `.csv` exports for all tabular datasets.

## Data Pipeline Rules & Invariants

- **District-First Structural Fidelity:** Districts serve as the immutable primary key. Zones are dynamically mapped from the master district list (`districtToZone[dist]`). Never hardcode static zone arrays.
- **Raw Club-Level Aggregation:** Never rely on summary sheets for critical compliance metrics (arrears, dues, missing officers). The pipeline aggregates raw club-level sheets (`All Rotaract Clubs`, `Rotaract clubs in arrears`, `No Rotaract club officers`, `ClubsTRFContribution`, `New Rotaract Clubs`) to guarantee data purity.
- **Baseline Compliance Cohort (Active-Only):** July 1 arrears and missing-officer counts used for deltas must intersect the July 1 issue list with today's active Rotaract clubs (`All Rotaract Clubs` / `Rotaract Club ID`). Terminated clubs (no longer active for any reason) are excluded from the July 1 denominator; termination is not treated as resolving dues or officer reporting. User-facing copy should say "July 1" and "terminated / no longer active" (not "July baseline" or "left the roster").
- **Full-Roster Terminations:** `uniqueTerminatedClubs` = July `1julyClubs.csv` IDs absent from today's Active roster, plus any issue-list terminated IDs missing from that file. Cohort `other` = July-active leavers with no July arrears/missing-officer issue.
- **Club Membership Growth:** Join `1julyClubs.csv` Members onto each active club as `previousMembers`; `memberGrowthAbs = current - previous`; `memberGrowthPct` uses the district convention (`prev > 0 ? abs/prev*100 : curr > 0 ? 100 : 0`).
- **Currency Conversion & Integer Rounding:**
  - Exchange rates are configured in `scripts/generate_dashboard_data.js` via `CURRENT_EXCHANGE_RATE` (e.g. `95` INR/USD for current data) and `BASELINE_EXCHANGE_RATE` (`95` INR/USD for July 1st baseline).
  - All club dues and rollups (district, zone, overall) must be converted to whole-number INR using `Math.round(amtUSD * RATE)`. No decimals are stored for INR dues.
  - TRF Foundation contributions remain tracked globally in USD (`$`).
- **Currency & String Formatting:** Clean currency strings with regex `parseFloat(val.toString().replace(/[^0-9.-]+/g, "")) || 0` to handle whitespace/newlines (e.g. `' USD Outstanding '`, `'Annual Fund\nYTD'`).
- **Interact Sponsor Matching:** Master data does not contain numeric IDs for sponsor clubs in `All Interact Clubs`. Do not attempt name-based matching on individual club profile pages (`/club/[clubId]`).

## How to Update Master Data

1. Place the new master Excel file in `fulldata/MasterData.xlsx`.
2. Update the release date and exchange rates in `data/metadata.json` (the single source of truth for all components, APIs, and ETL scripts):
   ```json
   {
     "dataAsOf": "30 Sep 2026",
     "lastUpdated": "30 Sep 2026",
     "currentExchangeRateINR": 95,
     "baselineExchangeRateINR": 95
   }
   ```
3. Run the generator script (or `npm run build`, which automatically runs it before building):
   ```bash
   npm run generate-data
   ```
4. Verify generated JSON and CSV files in `data/` and run `npm run validate-harness` to confirm data integrity.

