# Header Icon Controls + Top Charts Growth Default

Date: 2026-12-06  
Status: Approved for planning (pending written-spec confirmation)

## Goal

Reduce header clutter and lead Top Charts with growth. Club search and zone/district filters stay available behind icon popovers.

## Decisions

| Topic | Choice |
|---|---|
| Top Charts default | `growth` (was `compliance`) |
| Club search | Icon button opens popover |
| Zone / District filters | Separate filter icon opens popover |
| Popover pattern | Panel under the icon; outside click or Escape closes |
| Mutual exclusivity | Opening one popover closes the other |
| Active filter cue | Count badge on the filter icon |
| Architecture | Independent components (`ClubSearch`, `HeaderFilters`); no new layout shell |

## Behavior

### Top Charts

- `TopChartsSection` initializes category state to `'growth'`.
- Tab labels, order, and content are unchanged.

### Header (collapsed)

- Right-side controls show two icon buttons only: Search and Filter.
- Sticky header remains compact on desktop and mobile.
- Filter icon remains hidden on club and worldwide routes (same as today).
- Search icon remains available wherever `ClubSearch` currently mounts.

### Search popover

- Toggle via search icon (`aria-label="Search clubs"`, `aria-expanded`).
- Popover contains the existing club name/ID input and results list.
- Autofocus the input when opened.
- Selecting a club navigates to `/club/[id]` and closes the popover.
- Escape / outside click closes the popover.
- Opening Filter closes Search.

### Filter popover

- Toggle via filter icon (`aria-label` for filters, `aria-expanded`).
- Popover contains existing Zone and District multi-selects.
- Routing and selection logic stay unchanged.
- Escape / outside click closes the popover.
- Opening Search closes Filter.
- Count badge = number of selected zone values + selected district values. Badge hidden when count is 0.

## Components & Files

| File | Change |
|---|---|
| `components/sections/TopChartsSection.js` | Default `useState('growth')` |
| `components/ui/ClubSearch.js` | Icon trigger + popover wrapper; keep search/results behavior |
| `components/ui/HeaderFilters.js` | Icon trigger + badge + popover; keep filter routing |
| `app/globals.css` | Icon button, popover, and badge styles |
| `app/layout.js` | No structural change required unless classnames need a shared header-controls tweak |

### Mutual exclusivity mechanism

Use a lightweight browser custom event (for example `header-popover-open` with detail `{ id: 'search' | 'filters' }`) so each component closes when the other opens. Avoid introducing a new shared React context unless coordination proves insufficient.

## Accessibility

- Icon buttons are real `<button>` elements with clear `aria-label`s.
- `aria-expanded` reflects open state.
- Popovers are dismissible via Escape and outside click.
- Existing club-search keyboard navigation (arrows, Enter) is preserved inside the open panel.
- Focus moves to the search input when the search popover opens.

## Visual Standards

- Align with existing palette: primary `#0f4c81`, card white, border tokens from `globals.css`.
- Icon hit target about 36px.
- Popover: white background, subtle border/shadow, z-index above sticky header content.
- Badge: small circular/pill count on the filter icon using primary (or existing accent) styling.
- No long em dashes in any new copy.

## Out of Scope

- Changing filter semantics, API routes, or club search ranking.
- New header shell component / full redesign of brand/nav.
- Persisting open/closed popover state across navigations.
- Changing Top Charts tab contents or order.

## Success Criteria

1. Fresh load of Top Charts shows Growth selected.
2. Header does not show always-visible search input or zone/district selects.
3. Search and Filter each open a popover; only one is open at a time.
4. Active zone/district selections show a count badge on the filter icon.
5. Existing filter navigation and club search navigation still work.
6. `npm run validate-harness` still passes after implementation.
