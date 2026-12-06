# Privacy and Terms Accuracy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Update Privacy and Terms page copy so telemetry, recipients, security claims, public-data scope, and ODbL licensing match the running product.

**Architecture:** Copy-only edits in two App Router pages. Keep existing layout, cards, and CTAs. Do not change `lib/telemetry/axiom.js`, GA wiring, or Netlify headers in this plan.

**Tech Stack:** Next.js 16 App Router, React server components (`app/privacy/page.js`, `app/terms/page.js`), vanilla CSS via existing `card` classes.

## Global Constraints

- No long em dashes (Unicode `\u2014`) in UI copy, comments, or docs.
- Preserve visual structure (breadcrumb, header card, numbered sections, contact CTAs).
- Do not add cookie consent UI.
- Do not change Axiom ingest code or retention configuration.
- Currency example ₹95/USD and District 3291 exclusion stay as-is on Terms.
- Run `npm run validate-harness` before claiming done.

**Spec:** `docs/superpowers/specs/2026-12-06-privacy-terms-accuracy-design.md`

## File Map

| File | Responsibility |
|---|---|
| `app/privacy/page.js` | Privacy policy body + Last Updated |
| `app/terms/page.js` | Terms body (ODbL + Last Updated) |

---

### Task 1: Privacy - date, Axiom disclosure, retention accuracy

**Files:**
- Modify: `app/privacy/page.js`

**Interfaces:**
- Consumes: existing section structure (§2, §3, §4, §5)
- Produces: accurate Axiom + retention copy; `lastUpdated === 'December 2026'`

- [ ] **Step 1: Update Last Updated**

Replace:

```js
const lastUpdated = 'October 2026';
```

with:

```js
const lastUpdated = 'December 2026';
```

- [ ] **Step 2: Rewrite MCP / AI connector bullet in §2**

In the §2 list item currently titled **AI Assistant Connectors & MCP Servers (ChatGPT & Claude)**, replace the paragraph body with:

```jsx
<li>
    <strong>AI Assistant Connectors & MCP Servers (ChatGPT & Claude):</strong> We do not require, request, or collect end-user account details, email addresses, names, or passwords. The MCP server accepts analytical filter parameters (such as district numbers, club names, zone identifiers, or country names) needed to fulfill the query. When server observability is enabled, those filter parameters may also appear in short-lived operational telemetry (see Sections 4 and 5).
</li>
```

- [ ] **Step 3: Soften rate-limit wording in §3**

Replace the Platform Maintenance list item with:

```jsx
<li><strong>Platform Maintenance & Security:</strong> Monitoring service availability, mitigating denial-of-service (DDoS) risk at the edge or hosting platform, debugging server errors, and reviewing operational telemetry for reliability.</li>
```

- [ ] **Step 4: Add Axiom to §4 recipients**

Insert this list item after Netlify (before OpenAI):

```jsx
<li><strong>Axiom:</strong> Optional server-side observability. When configured, structured operational events from REST and MCP handlers (tool or route name, filter/query arguments, status codes, latency, client IP, user-agent, and session identifiers) are sent to Axiom for diagnostics. Chat transcripts and AI-platform account profiles are not sent to Axiom.</li>
```

- [ ] **Step 5: Replace §5 MCP zero-retention bullet**

Replace the **AI Connectors & MCP Query Data (Zero Retention)** list item with:

```jsx
<li>
    <strong>AI Connectors & MCP Operational Telemetry (14-30 Days):</strong> RSAMDIO does not store ChatGPT or Claude chat transcripts, prompt text as conversation history, or end-user account profiles. When Axiom telemetry is enabled, operational MCP and API events (including tool names, filter or query arguments, status, latency, client IP, user-agent, and session identifiers) are retained for diagnostic and security review for a maximum rolling window of 14 to 30 days, after which they are purged or aged out with the logging platform.
</li>
```

Keep the existing **Server Operational Access Logs (14-30 Days)** and **Web Analytics Data (14 Months)** bullets.

- [ ] **Step 6: Spot-check in browser or source**

Confirm `/privacy` shows December 2026, Axiom in §4, and no remaining "never log" / "Zero Retention" MCP claims for query parameters.

- [ ] **Step 7: Commit** (only if the user requested commits)

```bash
git add app/privacy/page.js
git commit -m "$(cat <<'EOF'
Align Privacy Policy with Axiom operational telemetry.

EOF
)"
```

---

### Task 2: Privacy - soften CSP, clarify public data scope

**Files:**
- Modify: `app/privacy/page.js`

**Interfaces:**
- Consumes: Task 1 privacy file state
- Produces: accurate §7 and §8 wording

- [ ] **Step 1: Update §7 intro and leadership / worldwide language**

Replace the §7 opening paragraph and the Leadership Directories bullet, and add a worldwide bullet. Target content:

```jsx
<p style={{ margin: '0 0 12px 0', fontSize: '14px', lineHeight: '1.7', color: 'var(--text-main)' }}>
    The data published by Rotaract Insights includes institutional public service records for Rotaract and Rotary clubs in South Asia (RI Zones 4, 5, 6, and 7), plus worldwide club and membership statistics available on the Worldwide views and related API endpoints:
</p>
<ul style={{ margin: '0 0 14px 0', paddingLeft: '20px', fontSize: '14px', lineHeight: '1.8', color: 'var(--text-muted)' }}>
    <li><strong>Club Rosters:</strong> Official club names, charter IDs, district alignments, community or university classifications, and sponsoring Rotary clubs.</li>
    <li><strong>Leadership Directories:</strong> Public leadership names and designations for District Governors (DG), District Rotaract Representatives (DRR), and District Rotaract Committee Chairs (DRCC / DRC).</li>
    <li><strong>Compliance Indicators:</strong> Aggregate membership headcounts, semi-annual dues arrears balances, and officer reporting status as compiled by Rotary International.</li>
    <li><strong>The Rotary Foundation (TRF):</strong> Voluntary club-level giving records to the Annual Fund and PolioPlus.</li>
    <li><strong>Worldwide Statistics:</strong> Global club, member, and country rankings published for benchmarking (outside the South Asia operational rollups).</li>
</ul>
```

Replace the Notice callout with:

```jsx
<p style={{ margin: 0, fontSize: '13.5px', lineHeight: '1.6', color: 'var(--text-muted)', background: 'var(--bg-gradient, #f8f9fa)', padding: '14px', borderRadius: '8px', borderLeft: '4px solid var(--primary, #0f4c81)' }}>
    <strong>Notice:</strong> Public leadership names for DG, DRR, and DRCC/DRC roles are displayed. Individual Rotaract member personal contact data (such as personal phone numbers, home addresses, government identification, or personal emails) is never collected, processed, or displayed.
</p>
```

- [ ] **Step 2: Soften §8 CSP claim**

Replace the Edge CDN Protection bullet with:

```jsx
<li><strong>Edge CDN Protection:</strong> Distributed edge security with DDoS mitigation, automatic threat blocking, and standard browser security headers (such as frame and content-type protections) configured on the hosting platform.</li>
```

- [ ] **Step 3: Grep for leftover overclaims**

Run:

```bash
rg -n "Zero Retention|never log|never.*store|rate limits|Content Security Policies|personal data \\(such as" app/privacy/page.js
```

Expected: no "Zero Retention"; no absolute never-log for MCP args; no "rate limits" / "Content Security Policies" overclaims; notice mentions leadership names.

- [ ] **Step 4: Commit** (only if the user requested commits)

```bash
git add app/privacy/page.js
git commit -m "$(cat <<'EOF'
Clarify Privacy public-data scope and security header claims.

EOF
)"
```

---

### Task 3: Terms - ODbL-1.0 polish and date sync

**Files:**
- Modify: `app/terms/page.js`

**Interfaces:**
- Consumes: existing §4 ODbL card
- Produces: ODbL-1.0 Attribution / Share-Alike / Keep Open + December 2026 date

- [ ] **Step 1: Update Last Updated**

Replace:

```js
const lastUpdated = 'September 2026';
```

with:

```js
const lastUpdated = 'December 2026';
```

- [ ] **Step 2: Replace §4 Open Data Licensing body**

Use this content inside the §4 card (keep the existing `h2`):

```jsx
<p style={{ margin: '0 0 12px 0', fontSize: '14px', lineHeight: '1.7', color: 'var(--text-main)' }}>
    Master datasets and public API outputs are provided under the <strong>Open Data Commons Open Database License v1.0 (ODbL-1.0)</strong>. The full license text is available at{' '}
    <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary, #0f4c81)' }}>
        opendatacommons.org/licenses/odbl/1-0/
    </a>.
</p>
<ul style={{ margin: 0, paddingLeft: '20px', fontSize: '14px', lineHeight: '1.8', color: 'var(--text-muted)' }}>
    <li><strong>Attribution:</strong> You must credit <em>Rotaract South Asia MDIO (RSAMDIO)</em> and <em>Rotary International</em> when republishing or producing derivative works.</li>
    <li><strong>Share-Alike:</strong> Any derivative database or enhanced dataset made publicly available must also be offered under the ODbL license.</li>
    <li><strong>Keep Open:</strong> You must keep the database (or a derivative database you publicly distribute) available under terms that preserve these freedoms; do not impose additional restrictions that prevent others from exercising ODbL rights.</li>
</ul>
```

- [ ] **Step 3: Confirm unchanged accurate sections**

Leave §5 currency (₹95/USD) and District 3291 text untouched. Leave §2 official-notice disclaimer untouched.

- [ ] **Step 4: Commit** (only if the user requested commits)

```bash
git add app/terms/page.js
git commit -m "$(cat <<'EOF'
Expand Terms ODbL-1.0 notice and sync Last Updated date.

EOF
)"
```

---

### Task 4: Harness verification and final copy scan

**Files:**
- Verify only: `app/privacy/page.js`, `app/terms/page.js`

**Interfaces:**
- Consumes: Tasks 1-3 complete
- Produces: green harness + no forbidden typography

- [ ] **Step 1: Em-dash and accuracy grep**

```bash
rg -n $'\u2014' app/privacy/page.js app/terms/page.js
rg -n "Axiom|14 to 30|ODbL-1.0|December 2026|worldwide|Keep Open" app/privacy/page.js app/terms/page.js
rg -n "Zero Retention|never log|Content Security Policies|enforcing rate limits" app/privacy/page.js app/terms/page.js
```

Expected: first command finds nothing; second finds the new accurate phrases; third finds nothing.

- [ ] **Step 2: Run harness**

```bash
npm run validate-harness
```

Expected: 0 errors (including no-em-dash check).

- [ ] **Step 3: Manual page check**

Open `/privacy` and `/terms` (local `npm run dev` or production). Confirm Last Updated December 2026, Axiom section, ODbL link, and contact CTAs still work.

- [ ] **Step 4: Optional follow-up note (do not edit unless asked)**

Claude/OpenAI submission packages still mention "0 days retention" in places. Track as a separate docs sync after this page pass.

- [ ] **Step 5: Final commit** (only if the user requested commits and prior steps were uncommitted)

```bash
git add app/privacy/page.js app/terms/page.js
git commit -m "$(cat <<'EOF'
Align Privacy and Terms pages with live telemetry and ODbL-1.0.

EOF
)"
```

---

## Spec coverage checklist

| Spec requirement | Task |
|---|---|
| Axiom recipient + ops telemetry disclosure | Task 1 |
| 14-30 day Axiom retention wording | Task 1 |
| Soften rate limits | Task 1 |
| Soften CSP | Task 2 |
| Officer names + worldwide scope | Task 2 |
| Terms ODbL-1.0 + Keep Open + URL | Task 3 |
| Last Updated December 2026 both pages | Tasks 1 and 3 |
| No em dash / harness | Task 4 |
| Out of scope: Axiom code, cookie banner | Not tasked |
