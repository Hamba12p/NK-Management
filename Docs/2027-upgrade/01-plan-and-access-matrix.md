# 2027 implementation plan and proposed access contract

This is a plan, not an implementation or passing test report. See [Phase 0](00-phase-0.md) for the blocking baseline requirements.

## Proposed field and row matrix (R04 / F8)

“Staff” means an authenticated, active account in one of the eight discovered roles. Keep intern start, expiry, password-change and disabled-access gates. Oversight is a separate future principal, never inferred from board or manager status.

| Data / action | All staff | Admin / manager | DPO | Future oversight |
| --- | --- | --- | --- | --- |
| Staff directory | ID, display name, role label, avatar, display tag and public job title | Same collaboration view; administration through separate guarded operation | Same collaboration view | None |
| Own profile | Own editable presentation/preferences | Same | Same | Minimal own identity only |
| Access-control metadata | No general directory access | Admin-only role/access operation; do not widen manager powers implicitly | No general directory access | None |
| Contact email / phone | No blanket directory exposure; own record and explicitly justified workflow only | Field-specific administration where required | Purpose-specific existing DPO flow | None |
| Hub events and teaching sessions | Teaching schedule fields and authorised notes | Structural changes | Same teaching access | Approved progress aggregates only |
| Meetings / other events | Existing membership and permitted role, not every event row | Existing management scope | Existing DPO scope | None |
| Learner core registration, enrolment, attendance, progress, plans | View and contribute; explicit class selection | Structural/deletion and curriculum controls | View and contribute | Approved progress aggregates only |
| Guardian contact, consent details, safeguarding | Presence booleans only by default | Private detail access; every read audited | Private detail access; every read audited | None |
| Equipment and roster | View, fault report, sign-out/return; teaching attribution | Structure, settings, rotation approval | Same staff contribution | None |
| General Hub settings | View | Edit | View | None |
| Guardian visibility setting | View policy summary | **Admin edits only** | View | None |
| External Office viewer setting | Observe chosen policy | Observe chosen policy | Can disable entirely | No viewer |

Before changing R04, trace all profile/event consumers, including Realtime payloads and join projections. Reuse the existing `staff_directory` concept where suitable, rather than granting whole-profile SELECT. Views must use invoker security with appropriate column grants, or carefully scoped RPCs with explicit caller checks and allowlisted fields. A narrow UI query alone does not protect the underlying relation. Validate `select=*`, guessed IDs, joins, RPC calls and Realtime access directly. [Supabase RLS reference](https://supabase.com/docs/guides/database/postgres/row-level-security).

Guardian/private registration classification needs special care: the current private registration relation also holds consent-related fields. Split public teaching registration from protected details additively; expose only presence booleans through a bounded helper. Never return private detail first and log later: the read audit and allowed projection should be one trusted operation.

## Regression harness

1. Recreate an isolated runtime from a reviewed schema-only baseline and synthetic fixtures; preserve the original migration files. Record the historical data-repair exception explicitly. Test new additive migrations on an empty baseline and on the current schema copy.
2. Discover routes from `artifacts/2027-upgrade/baseline/inventory.json`; resolve dynamic IDs from fixtures. Require every discovered route/method to have an expected result. Include anonymous, all eight roles, unknown roles, expired/inactive interns, volunteer representative exception, assigned/unassigned teachers, unknown descendants, and team-directory flag both ways.
3. Pin current proxy/sidebar/upload/Workspace/DPO/activity/notification behaviour before editing each fragile path. Expected current defects must be identified explicitly rather than accepted as permanent desired behaviour.
4. Provision synthetic users through local trusted administration, then sign in through actual Auth. Perform Data API SELECT/INSERT/UPDATE/DELETE/RPC tests using their sessions, never a service key masquerading as role coverage. Check blocked writes leave rows unchanged.
5. Capture 39 page templates × admin/volunteer × 390/768/1280, including expected redirects/denials. Add populated, empty, error and long-content states for touched pages. Keep cookies, credentials, real names and document data out of screenshots/logs.
6. Run the same route/API matrix and screenshot comparison after each phase. Add failed-save, orphan cleanup, >1,000-row pagination, retry/seat races, year boundaries, keyboard focus, slow network and offline recovery as their features arrive.

## Ordered changes and intended visual differences

| Phase | Small reviewable work units | Required proof / deliberate visible changes |
| --- | --- | --- |
| 0, finish | Local runtime; reproducible baseline; synthetic fixture coverage; route/API contract | Complete baseline before application edits |
| 1, safety | R02 trusted provisioning → R03 explicit routes → R04 directory/event restrictions → R08 sensitivity-aware preview → R01 throttling/audit preparation → R05/R06 dependencies/runtime → R15 settings → R17 hours → R19 runbook | Signup privilege test, all-role Data API/route matrix, restricted-preview network test, non-global lockout tests, clean Windows/CI install. Visible: honest settings/hours labels, safe-preview explanation and sensitivity control; retain board path |
| 2, foundations | F1 settings/checklist → F2 inventory/workstations → F3 roster/shared profile → F8 complete equal access | Exactly 70 distinct asset tags, idempotent seed, CPU/monitor/keyboard/mouse/HDMI readiness, UPS warning only, 20/10 capacity when ten ready, guardian denial and read audit. Visible: settings, checklist, first-check/maintenance/portable checkout/consumables, roster and coherent shared profile |
| 3, teaching | Extend F4 creation/calendar → F5 register/enrol/transfer/import → F6 Hub today/session identity/hours → F7 print kit → F9 inbox/preferences | Preserve curriculum, locked seats, no auto-promotion, generic enrolment alert, per-row preview errors and atomic writes, device-scoped session attribution. Visible: class picker, import preview, session controls, print layouts, filtered inbox and honest delivery states |
| 4, whole app | Shared components and responsive states; F10 Today; F11 search palette; F12 calendar; F13 recurring checks; F14 approval register; F15 volunteer approvals/OBX; F16 aggregate reports; F17 settings; R07/R10–R14/R16/R18 | Each feature meets its gate before the next. Dirty-state and retry tests, keyboard dialog tests, bounded pagination, cleanup failure tests, push terminal outcomes/access recheck, font/CSP comparison, privacy suppression. Visible: additive views/actions, labelled fields, recovery states, fine consistent surfaces, self-hosted typography, what's-new/footer version |
| 5, conditional | F18 feedback → F19 only after R04 and explicit approval → F20 floor map → F21 queued attendance; R09 restore handover | Only after Tiers 1/2 pass. Oversight remains unprovisioned pending approval. Safe offline retries bind account/session/learner and recheck current access before sync |

For F2, use parent workstations that are not counted as extra physical items: ten parents, 60 components and ten shared items. Seed physical item status `working`, leave `last_checked` null, and show “Not yet checked”. Do not invent technical specifications. A ready workstation uses component health; the setup checklist separately requires first inspection.

For F3/F6, retain existing login-profile assignments during transition and add roster-person links rather than repointing old foreign keys destructively. Extend event-based taught-hours with a stable session/person uniqueness key. Device preference storage must be keyed by account and session, contain only a roster ID, and clear on logout/account change.

For F14/R08, add draft/review/approved/review-due metadata and sensitivity labels. Until a document has an affirmative safe classification, use local viewing/download. Never hand a restricted signed URL to Microsoft. Defaults for approvers are editable in the register; do not put real approver identities into test fixtures.

R14 proposed fields for DPO review: `resolution_notes`, `closure_evidence_reference`, `resolved_at`, `resolved_by`, with a separate evidence relation if multiple references are needed. Show a preview of the proposed closure flow before enforcing it. No legal deadline is inferred. Activity logs use request IDs/action types, not requester text.

## Migration and release discipline

No new migration has been authored. The existing ordered migration list is in `inventory.json`; all 44 versions are already recorded on the linked host. Future order follows the table above: provisioning/access, document sensitivity, hours approval, settings/workstations/equipment, teaching roster and equal-access policies, teaching extensions, notification outcomes, wider-app additions, conditional stretch. Generate filenames with the CLI only when implementing each tested change.

Each migration needs explicit grants/RLS, index and constraint checks, idempotency verification and a per-file rollback note. Prefer disabling a new setting and rolling back app code while retaining additive data; do not publish speculative destructive down-migrations. Replacing a vulnerable policy is an intentional security change, but must preserve the documented collaboration contract.

Release remains prohibited until separately authorised. The final release checklist must include all phase evidence, every intentional visual difference, CI and Windows clean-install results, original-history integrity, tested backup/restore steps, ordered migration checksums and rollback notes, actual shared-account acceptance, 70-item inventory/capacity proof, all-role direct API results, private-field logging, small-group report suppression and honest push-device delivery evidence.
