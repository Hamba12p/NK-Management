# Application search: completed locally

Implementation commit: `f186f91` on `release/2027-upgrade`.

Search now discovers 48 pages and tools across 33 categories, with 27 permission-aware record sources. All 39 page templates are accounted for: 30 static destinations, four dynamic detail routes supplied by records, and five explicit authentication/access-state exclusions. A test fails if a future page is added without a coverage decision.

## Behaviour

- Search is available in the main and teaching-only headers on mobile, tablet and desktop. Ctrl/Cmd+K opens it; Escape closes it and returns focus. Tab and Shift+Tab remain inside the modal.
- Local keyword hints suggest relevant categories: printer → equipment, passport → onboarding, roll-call → sessions. No external AI service receives queries or records.
- Users choose pages/tools, records, or both; narrow by category; then use supported status, document/finding category, staff role, date, ownership and sorting controls. Dates use East Africa Time.
- Results retain existing document/task/meeting/announcement selection links and use real class/session/M&E/chat-room destinations. Tools without a dedicated URL explain which module to open. Settings links work even when searching from another Settings tab.
- All-category queries show up to five records per source. A chosen category has stable 20-record pages and a next-page indicator. Searches do not silently stop at 1,000 records.
- Partial failures preserve successful sources and page/tool results. Retry preserves the query. Pages/tools remain discoverable offline; database results require connectivity.
- Query input is limited to 120 characters and is treated as literal text, including punctuation and wildcard characters. At most four provider requests run at once, with a ten-second UI timeout.

The search catalogue covers work/documents/tasks/comments/attachments, meetings and announcements, chat, teaching/classes/sessions/curriculum/lessons/learners/equipment, staff and volunteering/onboarding/hours, M&E programmes/KPIs/findings/risks/reports, analytics, DPO tools, audit/history, notifications and settings.

This is module/tool discovery and title/name/reference-field search, not full-text indexing of uploaded file contents. The UI states that scope. A selected tool may open its owning module where no dedicated deep link exists.

## Access and privacy

Current route restrictions and RLS remain unchanged. Provider selection also respects role, teaching-only mode and the intern directory flag. The proposed equal-access teaching upgrade is not implicitly applied by search. Unknown roles and paths fail closed in discovery.

Queries use the signed-in user's Supabase client, bounded display projections and existing RLS. The staff directory uses its existing RPC. Notifications and personal hour entries explicitly bind the current account ID. Guardian/consent/safeguarding details, requester names, private contact fields, access-control metadata and audit payloads are excluded from global snippets. External notification destinations are rejected. Queries and results are not stored in browser storage or logged to telemetry.

## Evidence

| Check | Result |
| --- | --- |
| Existing + new Node tests | 47 passed |
| All-page coverage | 39/39 classified; unique catalogue IDs |
| Role discovery | Eight roles, representative-volunteer exception, intern flag and unknown paths tested |
| Actual local Data API | 105 permitted source queries across eight roles plus the representative variant; no HTTP errors |
| Literal search and injection string | `%`, `_`, `*`, quotes and an attempted filter-injection string tested against PostgREST |
| Pagination | 1,005 synthetic documents; page 51 returns the last five |
| Document category + ownership | Correct filtered result |
| Browser journeys | Admin and assigned volunteer: keyboard, focus return, mobile and suggestions pass; admin filters, failed-source retry, offline recovery and same-page Settings navigation pass |
| axe | Zero violations in the tested search dialogs; not a full-app accessibility certification |
| Browser exceptions | None in final journeys or route capture matrices |
| Lint | Zero errors; 14 pre-existing warnings in the full run; changed-file lint clean |
| Type-check / production build | Pass; final ordinary build restored after fixture captures |
| Database migrations / hosted writes | None |

Data API evidence uses native PostgreSQL 18 and PostgREST 16.8 with synthetic JWTs and a local schema copy. It does not claim hosted Auth, real-device, production performance or full application API acceptance. No hosted connection was needed for this search change.

## Visual comparison

234 before and 234 after screenshots cover all 39 routes × admin/volunteer × 390/768/1280. The original captures were taken before UI edits. When those files disappeared during verification, the baseline was reconstructed from unchanged commit `a61a20d` in an isolated checkout; the current application was not reverted. The isolated baseline build used webpack to accommodate the Windows checkout/junction layout. Current builds use the existing default build pipeline.

All route outcomes match. No new horizontal overflow was introduced. The two existing overflow cases are the admin Team and DPO Requests screens at 768px; their unrelated layouts were not changed.

Intentional differences: the search launcher is now visible on narrow screens and for teaching users; its 44px touch target can increase the shared header height and shift content below it; the expanded dialog supplies visible labels, category hints, filters, grouped results, paging, error/retry states and focus containment. Brand tokens and existing page content remain intact.

36 captures are pixel-identical. Three additional OBX comparisons differ at only three rounded-card corner pixels each, with identical dimensions and no OBX source changes; these small raster differences are retained in the comparison report rather than labelled identical. Remaining image differences occur in dashboard-shell captures, where the launcher/header change is expected. Representative dashboard and teaching captures were inspected visually.

- [Mobile search](../../artifacts/2027-upgrade/search/journeys/admin-search-390.png)
- [Desktop search](../../artifacts/2027-upgrade/search/journeys/admin-search-1280.png)
- [Volunteer mobile search](../../artifacts/2027-upgrade/search/journeys/volunteer-search-390.png)
- [Detailed comparison](../../artifacts/2027-upgrade/search/visual-comparison.json)
- [Data API results](../../artifacts/2027-upgrade/search/data-api-results.json)
- [Browser results](../../artifacts/2027-upgrade/search/journeys/results.json)

## Reproduction and delivery

`npm test` includes route coverage and search contracts. `scripts/2027/test-search-api.mjs` uses the existing Docker-free test cluster and PostgREST installation; it creates a new synthetic local database. `scripts/2027/run-search-validation.mjs` owns the local fixture/preview lifecycle for `journeys`, `baseline` or `after`. Build the fixture preview with `node scripts/2027/search-preview.mjs --build`; the baseline mode needs the isolated original-revision checkout named in that launcher. Raw logs remain local under the existing log ignore rule.

No new production dependency, migration, RLS grant, backend endpoint, deployment or push was introduced. Rollback is an application-code revert; no database rollback is required. Unrelated pre-existing image deletions under `artifacts/ui-before` and `artifacts/ui-after` were left untouched and unstaged.
