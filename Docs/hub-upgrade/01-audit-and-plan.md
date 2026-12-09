# Hub teaching upgrade — 9 December 2026

## Baseline and deployment

The working tree was clean. The linked project is `qrznspomvgcbcychpmsb`; the session's Supabase MCP connection points elsewhere and must not be used for this application. `supabase migration list --linked` confirmed all 41 repository migrations, through `20261128120000`, recorded remotely. No pre-existing local-only migrations were found. Management API SQL inspection returned HTTP 403, so migration history alone does not prove live schema, data, push webhook delivery or RLS behaviour.

Subsequent direct read-only PostgreSQL inspection using the workspace's configured database credentials succeeded. It confirmed zero classes, learners, sessions and working-equipment records, and the existing `push_dispatch_notifications` trigger. This verifies the empty operational state; it still does not prove device delivery.

Baseline: 26 Node tests pass; production build succeeds; ESLint reports zero errors and 14 existing warnings. No production records have been created or changed during the audit.

## Schema and behaviour differences

| Prompt concept | Existing implementation | Decision |
| --- | --- | --- |
| Curriculum template | `hub_curriculum` links a class/week to a workspace document | Preserve links; add `hub_programmes` and `hub_lessons` for reusable templates |
| Runnable cohort | `hub_classes` has name/description and active/inactive | Add programme, schedule, capacity and lifecycle fields; retain legacy statuses |
| Calendar | `generate_hub_rotation` creates five weekly events | New atomic creation generates every lesson, skipping closure dates |
| Supporting volunteers | `hub_session_assignments` has one row per session | Preserve it as lead assignment; add a support table |
| Enrolled | `learner_enrolments.status = active` | Retain `active` storage; label it Enrolled; extend with waitlisted |
| Progress | One week/status summary per learner/class | Keep summary and add task completion per lesson |
| Private registration | Learner name separate from guardian contacts | Keep names safe for roll-call; place age/contact/consent in a leadership/DPO-only table |
| Equipment | Name, asset tag and working/repair/new status | Add explicit computer classification; infer existing computer/laptop names, never assume nine |
| Notifications | User-scoped bell, preferences, push queue already exist | Extend with enrolments and a privacy-filtered body; no new channel or scheduler |
| Volunteer login | Most volunteers redirected to OBX | Allow active assigned teachers into the teaching routes only; retain OBX-only access for others |
| Oversight | No oversight role exists | Do not create a broad account; recommend a separately scoped progress-only role for approval |

## Implementation sequence

1. Programme/lesson seed, class wizard/calendar preview, class detail, explicit lifecycle and server role guards.
2. Private learner registration, existing-learner enrolment, locked seat allocation, waitlist/promotion, notification and welcome copy.
3. Learning journey, manager completion/export, role-aware Hub overview and task progress.
4. Rotation proposal/review, assignment warnings, teacher sessions, ad hoc Friday announcement and event hours.
5. Mobile/role/regression verification, then application-wide review and management decisions.

Run lint and production build after each implementation phase. Test database changes in a disposable local PostgreSQL database; keep hosted acceptance separate. Deliver additive migration files and application order. Do not create fake production cohorts or learners.

## Explicit assumptions

- Suggested times are editable placeholders: 09:00–11:00 for Entry; 14:00–16:00 for Advanced. The Hub must confirm them.
- Advanced entry without completed Entry is allowed with a manager note; never a test or grade.
- Completion is a manager/admin decision, informed by attendance and tasks.
- Capacity guidance uses working records explicitly classified as computers. Unclassified inventory must be reviewed.
- Advanced tracks are separate five-week cohorts; managers schedule Graphics after Web where learners take both.
- Existing lesson-plan links, equipment management and legacy cohorts remain accessible.

Technical reference: [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security). New private details need their own protected relation because row policies cannot hide selected columns.
