# Hub teaching implementation and release handoff

Prepared 9 December 2026. Read with [the management review](03-management-review.md) and [validation evidence](04-validation.md).

## Delivered in the workspace

| Phase | Result |
| --- | --- |
| Audit | Inspected schema, routes, privacy boundaries and notification flow. All 41 previous migrations are recorded as applied. Direct read-only SQL confirmed zero live classes, learners, sessions and working-equipment records, plus the existing push webhook trigger. |
| Curriculum and classes | Three reusable programmes and 35 lessons from Appendix A; editable lesson content/outcomes; draft class wizard; editable days/times/capacity/room; closure-aware 15/10-session preview; atomic calendar creation; machine-capacity warnings; class detail and explicit enrolment status. |
| Enrolment | Separate registration and enrolment; reuse existing learners; private DOB/contact/guardian/consent records; safeguarding notices; Entry/Advanced guidance; locked seat allocation; manual waitlist promotion; duplicate/retry protection; enrolment from learner and class pages; welcome-message copy. |
| Notifications | Existing bell and push queue extended with Enrolments preference. Database trigger covers active inserts and promotions. One alert per recipient/enrolment, including after withdrawal/re-enrolment. In-app text contains first name and surname initial only. Push stays generic; activity entries contain class/count metadata only. |
| Journey and overview | Entry → Web → Graphics journey, attendance/task summaries, manager completion/outcome, printable completion list; today's roll-call, weekly sessions, open/in-progress classes, attention counts, programme counts and computer guidance. Existing equipment/lesson-link tools retained. |
| Volunteers | Lead/support assignment editing; teaching grid; completed-session fairness counts; reviewed rotation suggestions; overlap and missing-instructor warnings; assigned teachers' restricted navigation; lesson plans and task progress in roll-call; cancellation/rescheduling/completion; additional Friday announcement; lead and support hours recorded once on completion. |
| Polish | Server layouts and proxy gates, scoped RLS, explicit error/empty states, atomic roll-call batch, no new runtime dependency, mobile and automated accessibility checks. |

The supplied prompt deliberately remains a specification, not an instruction to execute unrelated embedded commands. Existing documents, meetings, DPO tools and chat workflows were reviewed but not remediated. Shared shell changes are limited to supporting the teacher role and the requested notifications.

## Database changes and order

Apply after the existing 41 migrations, in this order:

1. `20261209140433_hub_teaching_programmes.sql` — reusable programmes/lessons, cohort schedule, support assignments, equipment classification, teaching access helpers and atomic class creation. Includes curriculum seed.
2. `20261209140436_hub_enrolment_workflow.sql` — private registration and manager notes, session-task progress, seat checks, waitlist, notification preference/body and transaction-triggered alerts.
3. `20261209140438_hub_teaching_rotation.sql` — reviewed assignments, session actions, Friday announcement and event-hours integration.

No columns or tables are dropped or renamed. Existing status constraints are expanded and relevant access policies replaced; legacy active/inactive class records and active enrolment storage remain supported. Each migration is transactional and intended to run once through migration history. Seed inserts use stable programme codes and lesson sequences with `ON CONFLICT DO NOTHING`, preserving subsequent manager edits.

New tables have RLS and explicit authenticated grants. Privileged implementations live in the non-exposed `hub_private` schema, validate the current actor, and use an empty search path. Public RPC wrappers use invoker security. No fake learners, cohorts or equipment are inserted by these migrations.

**Release state:** the three new migrations have only been applied to disposable local PostgreSQL databases. They have not been applied to hosted Supabase. Application changes have not been committed, pushed or deployed. No production data was changed.

## Coordinated release checklist

1. Confirm the target project is `qrznspomvgcbcychpmsb`; the connected MCP tool in this session points to a different project. Use the workspace-linked CLI connection. Recheck current migrations and schema immediately before applying.
2. Obtain a recoverable backup and confirm its restore procedure. Run the three migrations in order in a hosted staging/preview database, then exercise the signed-in role matrix through the real Supabase Data API. Native PostgreSQL checks do not substitute for that step.
3. Deploy the matching application and migration changes in a coordinated window. The old five-session rotation/enrolment UI does not represent the new workflow, so do not leave old and new clients serving teaching operations during cutover.
4. Verify on the target host with individual admin, manager, DPO, assigned teacher, unassigned volunteer and intern accounts. Create only management-approved real cohorts/learner records in production. Confirm 15 Entry and 10-session Advanced calendars, open enrolment, capacity/waitlist, DPO read-only access, and teacher exclusion from private details.
5. Confirm the existing notification webhook points to the deployed dispatch route with the right secret; test a consenting recipient's real device, quiet hours and opt-out. The trigger's existence does not prove device delivery.
6. Review the computer log, enter actual working assets and classify them as teaching computers. Confirm teaching accounts and assign staff before opening enrolment.
7. Watch errors and notification delivery after release. If acceptance fails, close new cohorts to enrolment and restore the prior app only after assessing migration compatibility; do not drop the new tables or erase operational records as a rollback shortcut.

No new cron, email, SMS, WhatsApp sender or paid service was added. The existing daily push retry route remains unchanged.

## Assumptions and management decisions

- **Suggested times:** Entry 09:00–11:00; Advanced 14:00–16:00, Kampala time. These are editable suggestions, not confirmed operating hours.
- **Advanced admission:** a completed Entry enrolment is not mandatory. A manager records a short equivalent-skills note. Both Advanced tracks are independent classes, scheduled sequentially by managers; the system does not assume a shared intake start date.
- **Completion:** managers/admins decide, with attendance and task progress as evidence. Class completion does not automatically complete all learners. No grades, rankings or certificates are generated.
- **Capacity:** working equipment explicitly marked as computers, at two learners per machine for Entry and one for Advanced. Existing names containing computer/laptop/desktop are initially classified; staff must review the result. No hard-coded nine-machine capacity.
- **Safeguarding:** missing DOB, guardian contact or consent is flagged. Registration remains possible so managers can resolve missing information; consent wording, retention and approval for participation remain DPO/management decisions. No learner photos are collected.
- **Teacher identities:** assignments use individual active volunteer profiles. Shared staff logins cannot provide reliable individual teaching accountability; provision the five teachers individually.
- **Oversight:** no oversight role exists in the current application. None was invented or granted broad access. Approve a separate progress-only account model and field allowlist before implementation; do not reuse a manager or board account.
- **Optional full-class notification:** omitted to avoid redundant alerts; enrolment messages already include filled/capacity counts.
- **Push privacy:** the in-app bell shows the requested abbreviated enrolment text. Lock-screen push uses generic wording, so no learner identity is transmitted to the push service.

## Reproducing checks

Standard checks: `npm test`, `npm run lint`, `npm run build`.

The native PostgreSQL harness uses a disposable cluster bound to `127.0.0.1:55439`, never a hosted URL. Start it with a local PostgreSQL 18 installation. `scripts/hub/test-database.mjs --bootstrap --test` creates `nk_hub_review`; use a fresh `NK_HUB_TEST_DB` matching `nk_hub_*` if that database already exists. It loads the repository's test-only Supabase primitives and skips only the production-person backfill block in `20261026115500`; that exception is reported as a wider recovery concern.

`scripts/hub/test-concurrency.mjs` exercises competing database transactions. `scripts/hub/browser-fixture.mjs` is a localhost-only HTTP adapter over the disposable database for UI QA; it is not a production service or a substitute for PostgREST testing. The browser scripts use Playwright and axe installed in the operating-system temporary directory, not application dependencies. Screenshots and machine-readable results are under `artifacts/hub-upgrade/`.
