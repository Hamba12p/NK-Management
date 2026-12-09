# NK Udada Staff Hub — management review and approval brief

**Prepared: 9 December 2026. Decision requested: approve a controlled Hub teaching release and a separate application renewal programme.**

The teaching additions are implemented and locally tested. Wider application readiness remains **provisional**: this review identifies **10 major concerns (S1) and 9 minor concerns (S2)** requiring ownership and acceptance criteria. No S0 blocker was established within the inspected evidence. This is not a claim that every possible defect or security vulnerability has been found.

The first priorities are identity/access controls, dependable CI and recovery, and preventing loss or unintended disclosure of staff documents. Keep the existing application in managed operation; do not treat successful compilation as approval for an unrestricted rollout.

## What was examined

The review inventoried 39 page routes, 23 API handlers and 44 migration files, then traced the main authentication, learner, teaching, document, workspace, notification, onboarding and compliance paths. Evidence includes source/configuration inspection, live read-only PostgreSQL metadata, migration history, local database regression and concurrency tests, dependency scans, and browser checks of the new teaching workflows.

The hosted database has all 41 previous migrations recorded. It currently contains no Hub classes, learners, sessions or working-equipment records. Every public table inspected has RLS enabled, but enabled RLS is not the same as a sufficiently narrow policy. The new migrations and application changes remain local.

The browser evidence uses a disposable local database and a local HTTP adapter. It does not certify hosted Supabase/PostgREST, live push devices, production performance, all roles across every older screen, or screen-reader operation. No production penetration testing, restore drill or legal compliance certification was performed.

## Approval packages

Effort ranges below are planning estimates for one engineer, excluding management decisions, third-party waiting time and formal security/legal review.

| Package | Approval sought | Proposed owner | Indicative effort | Acceptance condition |
| --- | --- | --- | --- | --- |
| A — Teaching launch | Confirm timetable, equipment, teacher accounts, safeguarding procedure and release window | Hub manager + DPO + engineering | 1–2 days for hosted acceptance and release after decisions | Real Data API role tests pass; approved cohort enrolment works; a consenting recipient receives the alert |
| B — Identity and privacy | Approve fixes R01–R04 and R08 | Engineering + DPO + account administrator | 3–5 days | No client-controlled privilege assignment; explicit route/field boundaries; named accounts; approved preview handling |
| C — Reliable delivery and recovery | Approve R05, R06, R09 and R19 | Engineering + operations | 2–4 days | Green CI on a supported runtime; dependency gate passes; reproducible schema; demonstrated restore |
| D — Staff usability and data quality | Approve R07, R10–R18 | Engineering + operational module owners | 4–7 days | Critical workflows pass keyboard/mobile/error tests; exports/counts are complete and truthful |

Set an accountable owner and a target date for each major finding before giving wider release approval. Costs should be agreed from these work packages; no monetary quote is implied.

## Major concerns — S1

| ID | Concern and evidence | Consequence | Proposed change and proof |
| --- | --- | --- | --- |
| R01 | The special board-login API compares submitted credentials to environment values, then signs into a different board account. It has no application rate limit before the comparison. `src/app/api/auth/board-login/route.ts:18`. | Shared identity weakens attribution; wrong guesses never reach the normal Supabase sign-in limiter. No successful attack was attempted. | Replace the alternate credential path with individually provisioned board accounts, or explicitly approve and constrain the exception. Add throttling and account audit tests. |
| R02 | New-user provisioning accepts a role from user-editable metadata, including admin/manager. `supabase/migrations/20260823000000_profile_identity_and_attribution.sql:72`. Public signup configuration was not verified. | If signup is enabled now or later, untrusted metadata can become an authorisation source. This is a conditional privilege-escalation risk, not evidence of an existing compromise. | Provision privileged roles through a trusted administrative operation; ignore role metadata in signup; verify hosted signup is disabled and test an attempted self-selected admin role. |
| R03 | The intern route allowlist includes `/dashboard` and applies the descendant-prefix test to it. Every dashboard subpath therefore satisfies that allowlist; only later individual gates provide protection. `src/proxy.ts:110`. | New or unlisted routes can accidentally become accessible to interns, including the intended team-directory feature boundary. | Match the dashboard root exactly and use an explicit route contract for descendants. Test each role against every page and API, including unknown future paths. |
| R04 | Live policies allow broad authenticated reads of `events` and `profiles`; profiles include email and access-control metadata. The teacher UI is restricted, but legacy direct Data API policy scope remains wider. `artifacts/hub-upgrade/linked-security-metadata.txt`. | Hiding navigation cannot prevent direct reads by a signed-in user. This is especially relevant before adding an oversight login. | Approve a field/row matrix and narrow views/RPCs. Preserve necessary team collaboration while testing direct API reads for teachers, interns, DPO and board roles. |
| R05 | Full dependency audit reports one critical `cross-spawn` advisory and one low `minimatch` advisory in development tooling. Runtime-only audit reports zero findings. | Windows development/build commands may be exposed under the advisory conditions; the configured high-severity audit gate fails. This is not a demonstrated browser exploit. | Update the affected dependency graph/override and lockfile in a separate maintenance change; rerun audit, tests and build on Windows and CI. [Vendor advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m). |
| R06 | CI selects Node 20, while `npm test` relies on `--experimental-strip-types`; the verified local runtime is Node 24.13.0. `.github/workflows/security.yml:20`, `package.json:11`. | The pipeline is not equivalent to the passing local test environment. Native type stripping was introduced after Node 20. | Pin a supported tested runtime across developer setup, CI and deployment; demonstrate a green clean install pipeline. [Node documentation](https://nodejs.org/api/typescript.html#type-stripping). |
| R07 | Workspace edits are held in component state and saved manually; switching documents replaces that state without a dirty-change guard. `src/app/dashboard/workspace/page.tsx:104,173`. | Staff can lose unsaved work by switching documents or leaving the page. | Add dirty state, navigation confirmation and clear save/retry status; consider scoped draft recovery after privacy review. Test switching, closing and failed saves. |
| R08 | Office previews send the signed private file URL to Microsoft's online viewer, without a sensitivity-specific branch. `src/components/DocumentModal.tsx:314`. | A third party receives a bearer URL for the selected document. Suitability for restricted or children's records needs a deliberate DPO decision. | Approve permitted document categories and disclosure wording, or use download/local viewing for restricted files. Verify restricted files never reach the external viewer. |
| R09 | A historical migration requires a named production person and roster record; replaying on an empty test database fails. Live profile policies also reference `hub_user_role`, which is absent from the repository migrations inspected. | Recovery and staging cannot be assumed to reproduce production. Backup/restore evidence was not available. | Separate one-off data repair from schema history; reconcile live schema drift; document and execute a restore rehearsal. Do not rewrite applied history casually. |
| R10 | Several older DPO/workspace controls lack persistent associated labels. The mobile sidebar has no modal focus containment, Escape handling or focus restoration. `src/app/dashboard/dpo/requests/page.tsx:19`, `src/components/Sidebar.tsx`. | Keyboard and assistive-technology users can struggle to identify controls or remain in navigation. | Use labelled fields and a proper mobile navigation dialog; verify keyboard order, focus, zoom and a real screen reader. The static scan's 65 major candidates are leads, not 65 confirmed defects. [W3C guidance](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html). |

## Minor concerns — S2

| ID | Concern and evidence | Proposed change and proof |
| --- | --- | --- |
| R11 | Document upload stores the object before its metadata row; a database failure returns without removing the orphan. `src/app/dashboard/documents/page.tsx:237–257`. | Add compensating cleanup and an administrator reconciliation procedure. Force metadata failure and prove no inaccessible orphan remains. |
| R12 | Several lists/exports lack pagination; onboarding export can hit the API row cap, history export includes only the loaded 100 revisions, and analytics silently treats failed counts as zero. New Hub loading also reads the permitted dataset rather than a bounded summary. | Define complete export semantics, paginate stable keys and use bounded summary queries. Test above 1,000 rows and with a denied/failed query; label partial results explicitly. |
| R13 | Push state uses `push_delivered_at` for no-device/inactive/attempt-limit outcomes as well as successful sends; no management delivery dashboard exists. `src/lib/notifications/push-server.ts`. | Store distinct terminal outcomes and surface failures. Revalidate resource access before delivery where relevant. Test revoked users, deleted devices, quiet hours and retry exhaustion. |
| R14 | DPO request status can be set to resolved without entering resolution evidence in that screen; requester text is copied into activity details. `src/app/dashboard/dpo/requests/page.tsx:17–20`. | Agree the closure fields, audit identifiers and retention rules with the DPO. Require the chosen closure evidence and minimise identifying text in general logs. Legal deadlines remain a DPO decision. |
| R15 | Settings offers a weekly email-digest preference despite no delivery service; creator tags require 2–4 characters in Settings while the database supports one-character tags. `src/app/dashboard/settings/page.tsx:79,117`. | Remove/disable the unavailable promise and align tag validation with the approved identity convention. Test one-character existing profiles and preference persistence. |
| R16 | Google font CSS is imported while CSP permits only same-origin styles/fonts. Image previews use remote signed Supabase URLs while `img-src` permits self/data/blob only. The production script policy also permits unsafe inline/eval. `src/app/globals.css:1`, `next.config.mjs:45–57`. | Self-host the approved brand fonts; deliberately allow the necessary image source; move towards a tested nonce/hash script policy. Verify fonts and previews under production headers before tightening. [CSP reference](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src). |
| R17 | Volunteer totals are labelled “Approved hours”, but manual hour rows have no approval state. The “this month” calculation checks month without year. `src/app/dashboard/volunteers/page.tsx:55`, `src/app/dashboard/volunteer-hours/page.tsx:62`. | Agree whether hours are self-reported or approved; label accordingly or add review. Correct date filtering and test identical months across years. Teaching completion now records lead/support hours once. |
| R18 | There is no app-wide browser/role regression suite, measured production mobile performance budget or verified offline recovery path. Passing Node tests and new-flow axe checks cover only part of the application. | Add representative role, keyboard, failed-network and low-bandwidth journeys to CI; measure real-host performance before claiming readiness. Keep personal data out of telemetry. |
| R19 | README/setup and review material is inconsistent: `scripts/review/verify-all.mjs` expects Prisma/OppScout files unrelated to this repository; the review directory contains an OppScout report. Role descriptions also lag access rules. | Replace obsolete operational guidance with one supported setup/release/access runbook and an evidence register. A new maintainer should complete setup and recovery without undocumented knowledge. |

## Operational decisions needed for the teaching release

1. Confirm morning/afternoon start times and the first Entry, Web and Graphics cohort dates. The supplied 09:00 and 14:00 suggestions are editable, not organisational commitments.
2. Record the actual computers and their condition. The live equipment log currently reports zero working records; expected incoming machines must not be counted before arrival and readiness.
3. Confirm the five individual teaching accounts and who may lead, support, approve rotation and record completion.
4. Approve the handling of incomplete guardian contact/consent, retention periods and who resolves safeguarding notices before participation. The software flags gaps; it does not substitute for the safeguarding process.
5. Confirm a controlled hosted acceptance/release window and a person responsible for notification/device checks.
6. Define the proposed oversight login separately: progress-only fields, named users, export permission and review date. Do not provision it by reusing manager or board access.

## Strengths to preserve

- Supabase authentication is revalidated server-side; scoped file-access routes return short-lived signed links after access checks.
- Live public tables have RLS enabled, and guardian details already had a separate private relation. The new registration data follows that separation.
- Workspace versions, recoverable deletion, notification preferences and existing event-linked hours provide useful foundations.
- The new teaching flow has database seat locks, transaction-triggered notifications, no automatic waitlist promotion, and no grading or ranking of learners.

## Coverage across the review lenses

Accessibility/usability: labels, navigation, form/error states, new-flow axe and mobile checks. Performance/resilience: query bounds, error reporting, asset policy and save/recovery paths; no invented speed score. Consistency/maintainability: shared tokens, route contracts, migrations, dependencies and CI. Trust/content: third-party previews, misleading settings/totals and private log fields. Future interfaces: explicit RPC and role boundaries are preferable to adding automation before the data/access model is settled; no AI feature is recommended as a prerequisite.

Static token inventory found 77 CSS colour tokens, seven literal font sizes, six border radii and 20 `!important` declarations. These counts describe the system; they are not defects on their own.

**Next management action:** approve package A's operating decisions and nominate owners/dates for packages B–D. Engineering can then turn each accepted finding into a separately reviewable change with the proof listed above.
