# Header Icon Controls + Growth Default Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Default Top Charts to Growth and collapse header club search / zone-district filters into icon popovers with a filter count badge.

**Architecture:** Keep `ClubSearch` and `HeaderFilters` independent. Each owns an icon button + popover. Mutual exclusivity via `window` custom event `header-popover-open`. Styles live in `app/globals.css`. One-line default change in `TopChartsSection`.

**Tech Stack:** Next.js 16 App Router, React 19 client components, vanilla CSS, react-select (existing).

## Global Constraints

- No long em dashes (Unicode `\u2014`) in UI copy, comments, or docs.
- Preserve existing filter routing and club search API behavior.
- Hide `HeaderFilters` on club and worldwide routes (unchanged).
- Palette: primary `#0f4c81`; glass/sticky header patterns in `globals.css`.
- Run `npm run validate-harness` before claiming done.

**Spec:** `docs/superpowers/specs/2026-12-06-header-controls-growth-default-design.md`

## File Map

| File | Responsibility |
|---|---|
| `components/sections/TopChartsSection.js` | Default category `growth` |
| `components/ui/ClubSearch.js` | Search icon + popover + existing lookup |
| `components/ui/HeaderFilters.js` | Filter icon + badge + popover + existing selects |
| `app/globals.css` | Icon button, popover panel, badge styles |

---

### Task 1: Default Top Charts to Growth

**Files:**
- Modify: `components/sections/TopChartsSection.js`

**Interfaces:**
- Consumes: existing `CATEGORIES` / `category` state
- Produces: initial `category === 'growth'`

- [ ] **Step 1: Change default state**

Replace:

```js
const [category, setCategory] = useState('compliance');
```

with:

```js
const [category, setCategory] = useState('growth');
```

- [ ] **Step 2: Verify locally**

Open `/` and confirm the Top Charts strip highlights Growth first.

- [ ] **Step 3: Commit** (only if user requested commits)

```bash
git add components/sections/TopChartsSection.js
git commit -m "$(cat <<'EOF'
Default Top Charts category to Growth.

EOF
)"
```

---

### Task 2: Shared header popover CSS

**Files:**
- Modify: `app/globals.css`

**Interfaces:**
- Produces: classes `.header-icon-btn`, `.header-icon-btn.is-active`, `.header-popover`, `.header-popover-panel`, `.header-filter-badge`, updated `.club-search` / `.header-filters`

- [ ] **Step 1: Add CSS after `.header-controls` block**

```css
.header-icon-btn {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 1px solid var(--border-color);
    border-radius: 8px;
    background: var(--card-bg);
    color: var(--text-muted);
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.header-icon-btn:hover,
.header-icon-btn.is-active {
    background: var(--primary-light);
    color: var(--primary);
    border-color: var(--primary);
}

.header-icon-btn svg {
    width: 18px;
    height: 18px;
    display: block;
}

.header-popover {
    position: relative;
}

.header-popover-panel {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    min-width: 260px;
    padding: 12px;
    background: var(--card-bg);
    border: 1px solid var(--border-color);
    border-radius: 10px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.12);
    z-index: 1200;
}

.header-filters .header-popover-panel {
    min-width: 320px;
}

.header-filters-fields {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.header-filter-badge {
    position: absolute;
    top: -5px;
    right: -5px;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--primary);
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    line-height: 16px;
    text-align: center;
    pointer-events: none;
}

.club-search {
    position: relative;
    width: auto;
}

.club-search .header-popover-panel {
    width: min(300px, 90vw);
}

.club-search-results {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    /* keep existing list styles */
}
```

Also update mobile rule that forced `.club-search { width: 100%; }` so the icon remains compact (width auto) under `@media (max-width: 768px)`.

- [ ] **Step 2: Visual check** after components land in Tasks 3-4.

---

### Task 3: ClubSearch icon popover

**Files:**
- Modify: `components/ui/ClubSearch.js`

**Interfaces:**
- Consumes: `header-popover-open` CustomEvent `{ detail: { id: 'search' | 'filters' } }`
- Produces: dispatches `header-popover-open` with `{ id: 'search' }` when opening

- [ ] **Step 1: Rewrite component shell**

Keep `normalizeClubResult`, debounce fetch, keyboard navigation, and `goToClub`. Add:

```js
const PANEL_ID = 'search';
const [panelOpen, setPanelOpen] = useState(false);
const inputRef = useRef(null);

useEffect(() => {
    const onPeer = (event) => {
        if (event.detail?.id && event.detail.id !== PANEL_ID) {
            setPanelOpen(false);
        }
    };
    window.addEventListener('header-popover-open', onPeer);
    return () => window.removeEventListener('header-popover-open', onPeer);
}, []);

useEffect(() => {
    if (panelOpen) {
        window.dispatchEvent(new CustomEvent('header-popover-open', { detail: { id: PANEL_ID } }));
        inputRef.current?.focus();
    }
}, [panelOpen]);

// outside click: close panel when mousedown outside wrapRef
// Escape: if panelOpen, close panel (existing results Escape still works)

const togglePanel = () => setPanelOpen((v) => !v);
```

Render structure:

```jsx
<div className="club-search header-popover" ref={wrapRef}>
  <button
    type="button"
    className={`header-icon-btn${panelOpen ? ' is-active' : ''}`}
    aria-label="Search clubs"
    aria-expanded={panelOpen}
    aria-controls="header-club-search-panel"
    onClick={togglePanel}
  >
    {/* search SVG */}
  </button>
  {panelOpen && (
    <div id="header-club-search-panel" className="header-popover-panel" role="dialog" aria-label="Search clubs">
      {/* existing label + input (with inputRef) + results list */}
    </div>
  )}
</div>
```

Use a simple inline SVG magnifying glass (no new dependency).

- [ ] **Step 2: Manual test**

Open search, type 2+ chars, pick a club, confirm navigation. Open filter while search open: search closes.

---

### Task 4: HeaderFilters icon popover + badge

**Files:**
- Modify: `components/ui/HeaderFilters.js`

**Interfaces:**
- Consumes/Produces: same `header-popover-open` event with `id: 'filters'`
- Badge count: `displayZone.length + displayDistrict.length`

- [ ] **Step 1: Add panel state and peer listener** (mirror ClubSearch with `PANEL_ID = 'filters'`).

- [ ] **Step 2: Wrap existing Selects**

```jsx
const filterCount = displayZone.length + displayDistrict.length;

return (
  <div className="header-filters header-popover" ref={wrapRef}>
    <button
      type="button"
      className={`header-icon-btn${panelOpen ? ' is-active' : ''}`}
      aria-label="Filter by zone and district"
      aria-expanded={panelOpen}
      aria-controls="header-filters-panel"
      onClick={() => setPanelOpen((v) => !v)}
    >
      {/* filter funnel SVG */}
      {filterCount > 0 && (
        <span className="header-filter-badge" aria-label={`${filterCount} filters active`}>
          {filterCount}
        </span>
      )}
    </button>
    {panelOpen && (
      <div id="header-filters-panel" className="header-popover-panel" role="dialog" aria-label="Zone and district filters">
        <div className="header-filters-fields">
          {/* existing Select components */}
        </div>
      </div>
    )}
  </div>
);
```

Outside click / Escape close the panel. Keep `if (!mounted || isClubRoute || isWorldwideRoute) return null`.

- [ ] **Step 3: Manual test**

Select a zone; badge shows. Clear filters; badge hides. Mutual exclusivity with search works.

---

### Task 5: Verify harness

- [ ] **Step 1: Run** `npm run validate-harness`
- [ ] **Step 2: Spot-check** `/`, `/zone/5`, `/district/3011` header behavior in the browser if local server is running.

---

## Spec coverage check

| Spec requirement | Task |
|---|---|
| Growth default | Task 1 |
| Search icon popover | Task 3 |
| Filter icon popover | Task 4 |
| Outside click / Escape | Tasks 3-4 |
| Mutual exclusivity | Tasks 3-4 |
| Filter count badge | Task 4 |
| CSS / a11y | Tasks 2-4 |
| validate-harness | Task 5 |
