# Validation record — 9 December 2026

## Evidence and limits

| Check | Result | Scope |
| --- | --- | --- |
| Baseline unit tests | 26 passed | Existing Node suite |
| Final unit tests | 32 passed | Existing tests plus calendar, rotation, teacher routes and generic enrolment push |
| Lint | Zero errors; 14 pre-existing warnings at last complete run | No unrelated warning cleanup performed |
| Production build | Passed; final output in `final-build.txt` | Local Next.js/TypeScript build, not deployment |
| Migration history | 41 pre-existing local versions match hosted history | Workspace-linked project, not the unrelated MCP project |
| Live read-only inspection | Zero classes, learners, sessions, working equipment; notification webhook trigger exists | No private learner records fetched or changed |
| PostgreSQL replay | 44 migration files applied in a disposable PostgreSQL 18 database | Test auth/storage primitives; skips the historical named-person data backfill only |
| SQL regression | Passed | Calendar count/closure, draft gate, capacity, retry/deduplication, waitlist/promotion, abbreviated notifications, opt-out, registration/guardian RLS, support roll-call, task progress, DPO reads, intern denial, Advanced note/two tracks, completion, lead/support hours, Friday announcement, rescheduling/cancellation and double-booking rejection |
| Concurrency | Passed | Two competing requests for one seat; one commits, one receives capacity error |
| Browser workflow | Passed | Local HTTP fixture adapter with real disposable PostgreSQL policies/RPCs; create → open → register → enrol → roll-call/task → teacher route denial |
| Mobile reflow | No horizontal overflow in tested pages | Wizard at 375 px; Hub and Volunteers at 320, 375, 768, 1280 px |
| axe automated accessibility | Zero violations in tested main regions | Wizard, learner enrolment, roll-call, Hub overview and Volunteers; not full WCAG certification |
| Browser JavaScript errors | None in successful test runs | New teaching workflows |
| Dependency audit | 1 critical and 1 low development-tool finding; 0 runtime-only findings | Unfixed pending separate maintenance approval |
| Hosted advisors API | HTTP 403 | Direct read-only PostgreSQL inspection used instead; no claim of a clean hosted advisor report |

## Evidence files

- `artifacts/hub-upgrade/linked-inspection.txt` and `linked-security-metadata.txt`: live read-only metadata and counts.
- `artifacts/hub-upgrade/database-tests.txt`, `final-database-run.txt`: disposable database regression output.
- `artifacts/hub-upgrade/concurrency-results.json`: one-seat race result.
- `artifacts/hub-upgrade/browser-results.json`, `browser-review-results.json`: browser/reflow/axe outcomes.
- Screenshots in the same directory: class creation, enrolment, teacher sessions, roll-call, Hub and volunteer rotation.
- `npm-audit.json`, `npm-audit-runtime.json`: dependency evidence.
- `ui-static-candidates.md`: heuristic candidates, not confirmed findings.

## Not established by these checks

The new migrations are not hosted. No new app deployment, real-device push delivery, production PostgREST acceptance, real phone/network timing, screen-reader pass, 200% text/400% browser zoom pass, formal penetration test or restore drill is claimed. Existing unrelated modules received source-level review and selected metadata checks, not full end-to-end runtime validation.

The local fixture server is not shipped application infrastructure. It binds to localhost, uses only the disposable database and synthetic identities, and exists solely to make UI paths testable without creating production records. Native PostgreSQL validates SQL/role behaviour but does not reproduce every Supabase Auth/Storage/PostgREST integration detail.
