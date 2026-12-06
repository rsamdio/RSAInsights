# Privacy and Terms Accuracy Update

Date: 2026-12-06  
Status: Approved for planning

## Goal

Bring `/privacy` and `/terms` into line with how the product actually works: Axiom operational telemetry, current security/rate-limit claims, public leadership names, worldwide data scope, and ODbL-1.0 wording. Copy-only; no telemetry code or cookie-consent UI.

## Decisions

| Topic | Choice |
|---|---|
| Scope | Necessary accuracy fixes only (no GA consent banner) |
| Approach | Copy-only edits to Privacy and Terms pages |
| Axiom retention wording | Align with existing ops-log window: 14-30 days |
| IP handling | Disclose that operational telemetry may include client IP (no code redaction in this work) |
| Rate limits / CSP | Soften overclaims to match Netlify/edge reality |
| Terms ODbL | Add ODbL-1.0, Keep Open, and license URL |
| Last Updated | December 2026 on both pages |
| Out of scope | `lib/telemetry/axiom.js` changes, cookie banners, connector submission markdown rewrites |

## Evidence grounding

| Claim today | Reality |
|---|---|
| MCP queries never logged / zero retention | `lib/telemetry/axiom.js` logs tool args, IP, user-agent, session when `AXIOM_TOKEN` is set |
| Recipients omit Axiom | Axiom is an active observability partner |
| App enforces rate limits | No app-level limiter in repo; capacity protection is edge/platform |
| Strict Content Security Policies | `netlify.toml` sets basic headers (`X-Content-Type-Options`, `X-Frame-Options`), not a CSP |
| Individual member personal data never displayed | DG/DRR/DRC **names** are shown in `data/district_officers.json` and UI |
| Institutional data is Zones 4-7 only | Product also publishes worldwide stats |
| ODbL without version/link | `public/openapi.json` uses `ODbL-1.0` |

## Privacy page changes (`app/privacy/page.js`)

1. Set `lastUpdated` to `December 2026`.
2. **Categories / retention:** Replace absolute MCP "zero retention / never log" language with:
   - No chat transcripts or end-user account profiles stored by RSAMDIO.
   - When Axiom telemetry is enabled, operational events may include tool name, filter/query args, status, latency, client IP, user-agent, and session id.
   - Retained for diagnostic and security use for up to 14-30 days.
3. **Recipients:** Add Axiom (observability / structured logs).
4. Soften rate-limit wording to edge/platform capacity protection.
5. Soften CSP wording to TLS plus standard security headers.
6. **Public records:** Clarify leadership **names** are published; personal phones/emails are not. Mention worldwide statistics in addition to Zones 4-7.

## Terms page changes (`app/terms/page.js`)

1. Set `lastUpdated` to `December 2026`.
2. Expand ODbL section: version `ODbL-1.0`, Attribution, Share-Alike, Keep Open, link to `https://opendatacommons.org/licenses/odbl/1-0/`.
3. Leave currency (₹95/USD) and District 3291 exclusion text unchanged (still accurate).

## Non-goals

- Cookie consent / CMP
- Hashing or dropping IPs in Axiom
- Rewriting Claude/OpenAI submission packages in this pass (optional follow-up if those packages still say "0 days retention")

## Success criteria

- Privacy no longer claims MCP queries are never logged when Axiom can log them.
- Axiom appears in the third-party recipient list.
- Overclaims on rate limits and CSP are removed or qualified.
- Officer-name and worldwide scope language matches the product.
- Terms ODbL matches OpenAPI `ODbL-1.0`.
- Both pages show Last Updated: December 2026.
- No em dashes; `npm run validate-harness` passes.
