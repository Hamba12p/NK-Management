# Static scan results

Files scanned: 1 .css, 88 .tsx
Candidates by suggested severity: S0: 0, S1: 65, S2: 0, S3: 2

> Heuristic candidates only. Confirm each before reporting it as a defect. A clean scan is not a pass: rendered contrast, focus order, screen reader output and performance are not tested here.

## Findings

### input-no-label (S1, 63 found)
form control with no id, aria-label or wrapping <label>
Fix: Associate a visible label (htmlFor/id, wrapping label, or aria-label).
- src\app\dashboard\activity-log\page.tsx:313 [low]
- src\app\dashboard\activity-log\page.tsx:334 [low]
- src\app\dashboard\announcements\page.tsx:224 [low]
- src\app\dashboard\announcements\page.tsx:237 [low]
- src\app\dashboard\dpo\incidents\page.tsx:19 [low]
- ... and 58 more

### click-on-noninteractive (S1, 2 found)
click handler on <div> with no role, tabIndex or key handler
Fix: Use <button> or <a>/<Link>. Otherwise add role, tabIndex=0 and Enter/Space handling.
- src\app\dashboard\documents\page.tsx:567 [medium]
- src\components\Sidebar.tsx:218 [medium]

### 100vh (S3, 2 found)
`100vh` can clip content under mobile browser chrome
Fix: Use `100dvh` (or `svh`/`lvh`) with a `vh` fallback.
- src\app\globals.css:240 [medium]
- src\app\globals.css:263 [medium]

## Symmetry report (token drift)

- Distinct literal colors in declarations: 0 (plus 77 defined as custom-property tokens)
- Distinct font sizes: 7; font weights: 3
- Distinct border radii: 6
- Distinct z-index values: 1 (max 30)
- `!important` declarations: 20
