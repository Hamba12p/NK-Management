# 2027 upgrade: Phase 0 audit and baseline

Historical baseline. For the subsequently authorised non-visual R02 fix and Docker-free test path, see [R02 follow-up](02-r02-and-local-runtime.md). The full interface screenshot baseline remains incomplete.

Audit date: 10 Dec 2026 (EAT). Branch: `release/2027-upgrade`.
Application baseline: `3004d39a0928b6501e60df08fe27562749407aac`.

**Status: Phase 0 blocked, not complete. Phases 1–5 have not begun.**

The prompt requires an authenticated synthetic screenshot baseline before application changes. A complete local Supabase environment is unavailable, and the retained native PostgreSQL fixture cannot start. Application code, migrations, hosted configuration and hosted records were not changed. This commit contains audit tooling, evidence and the implementation plan only. Nothing was pushed or deployed.

## Findings requiring immediate attention

1. Hosted Auth returned HTTP 200 with `disable_signup=false`. The live `handle_new_user` definition still uses user-editable role metadata. R02 is therefore not protected by the assumed disabled-signup configuration. This was established through read-only settings/schema inspection; no signup or privilege-escalation attempt was made. Check the linked project's **Authentication → Sign In / Providers → Allow new users to sign up** setting. Disabling signup is a hosted operational change and was not performed in this local-only task. [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration).
2. The hosted migration history now contains **all 44 repository versions**, including the three teaching migrations dated 9 Dec. The prompt and the previous review's 41-version snapshot are outdated. History proves those versions are recorded, not that every object is drift-free or that the application has been deployed.
3. `profiles_read_authenticated` and `events_read_authenticated` are the two current unconditional public-schema policies. No public ordinary table lacked RLS, but enabled RLS does not establish appropriate row or field restrictions.

## Baseline results

| Check | Result | Evidence / limits |
| --- | --- | --- |
| Initial working tree | Clean on `main`; new release branch created | Base commit above |
| Node / npm | 24.13.0 / 11.6.2 on Windows | Current runtime; not yet pinned |
| `npm test` | 32 passed, 0 failed | Existing Node suite only |
| `npm run lint` | Pass; 0 errors, 14 warnings | Existing warnings retained |
| `npx --no-install tsc --noEmit --incremental false` | Pass | Exit 0; empty output |
| `npm run build` | Pass | Next.js 16.4.6; local production compilation |
| Dependency audit | 1 critical (`cross-spawn`), 1 low (`minimatch`) | Not remediated; high-severity gate would fail |
| Route inventory | 39 page templates; 23 API handlers; 1 auth callback handler | Methods and paths in `inventory.json`; inventory is not an access test |
| Migration inventory | 44 local versions match 44 recorded hosted versions | Read-only schema query |
| Hosted operational counts | 0 classes, learners, sessions and equipment | Aggregate counts only; no person rows fetched |
| Hosted signup | Enabled according to public Auth settings | `disable_signup=false`; no test registration |
| Local Supabase | Unavailable | CLI 2.109.1 cannot find Docker engine pipe; Docker executable not found in PATH or standard installation path |
| Retained local PostgreSQL | Cannot start | Port 55439 refused connections; retained temporary cluster lacks `pg_notify` |
| Existing DB/browser regressions | Not rerun | Their native PostgreSQL fixture is unavailable; adapter is not full Auth/PostgREST/Storage |
| Public screenshots | Login captured at 390, 768, 1280 px | Anonymous, isolated browser, no personal data, no external browser requests; no overflow or JavaScript errors |
| Required authenticated screenshots | **Blocked: 0 of 234 role/viewport/template captures completed** | 39 × 2 roles × 3 widths; dynamic routes need synthetic resource IDs and expected denials must be recorded |
| Full role/API matrix | Not implemented or run | Eight schema roles require real local Auth/Data API tests |
| Static UI scan | 65 S1 and 2 S3 candidates | Heuristic leads, not confirmed defects or an accessibility score |

Evidence: [baseline directory](../../artifacts/2027-upgrade/baseline). Raw build/lint/test logs remain locally available there (`*.log` is already ignored); concise outcomes are retained in `status.json`. Other metadata, audit JSON, scanner candidates and PNGs are versioned.

Public captures: [390 px](../../artifacts/2027-upgrade/baseline/login-390.png), [768 px](../../artifacts/2027-upgrade/baseline/login-768.png), [1280 px](../../artifacts/2027-upgrade/baseline/login-1280.png). These are before images only. There are no after images or intended application visual changes yet. External font requests were blocked by the capture harness; existing production CSP also does not allow the Google stylesheet. These images do not certify the approved fonts.

## Subsystem map and differences from the prompt

Authentication is revalidated in `src/proxy.ts`, with extra access logic in `src/lib/staffhub-access.ts`, handlers, database policies and RPCs. Sidebar visibility is a separate consumer of the same concepts. Browser screens access Supabase directly, so route changes alone cannot deliver equal access or fix data exposure. Teaching writes use database RPCs, event-backed sessions, seat locks, assignment relations and event-linked hours. Notification creation and push delivery are separate steps. Preserve these boundaries.

| Subject | Current evidence | Consequence |
| --- | --- | --- |
| Roles | Live constraint has `admin`, `manager`, `dpo`, `volunteer`, `volunteer_senior`, `volunteer_lead`, `board_advisor`, `intern` | There is no `board` value or oversight role in that constraint |
| `hub_user_role` | Live SQL helper returning `profiles.role`; no public role enum; absent from repository migration text | Reconcile the helper as schema drift; do not invent another account role |
| Teaching rollout | All three teaching versions are recorded remotely; operational tables remain empty | Never reapply or rewrite the recorded files; app deployment state remains unverified |
| Equal teaching access | Volunteers need an active profile and teaching assignment; most are otherwise OBX-only; learner directory is admin/manager/DPO | F8 must change proxy, page queries, RPC guards and RLS together |
| Intern routes | `/dashboard` participates in a descendant-prefix allowlist | R03 defect persists; preserve the team feature flag and intern start/expiry/password checks |
| Shared identity | Shared-login naming and an unstructured contributor-name cookie already exist | Reuse identity presentation, but a cookie is not a session-scoped roster relation |
| Roster | Teaching points to login-backed `volunteer_profiles`; a distinct OBX roster also exists | Add a teaching-person relation without converting OBX records into invented instructors |
| Equipment | `is_computer` and basic equipment statuses exist; capacity counts working computer rows | No component/parent readiness model or 70-item seed exists yet |
| Classes | Programme creation, calendar, lifecycle, Friday announcement, rescheduling and seat allocation already exist | Extend these paths; do not duplicate the curriculum or enrolment workflow |
| Learner privacy | Guardian relation and newer private registration relation are separate | Do not expose entire registration rows wholesale; classify consent/private fields before equal-access migration |
| Team email issue | Source now shows “Shared volunteer login”, “Organization account” or “Email pending profile sync” | The quoted “No email provided” string is already absent; authenticated rendering remains unverified |
| Canvas and rules | Base surface is already `#F8F4F1`; card/record rules are 1px burgundy | Do not recolour these globally based on an outdated symptom |
| Palette | Existing text is `#392F35`; teal/apricot/DM Mono and compatibility aliases remain | The prompt's short brand list does not describe every existing token; preserve semantics until screenshot review |
| Fonts | CSS imports Google fonts; production CSP allows same-origin styles/fonts | Self-hosting remains needed, preserving font metrics |
| Organisational facts | Team names/emails and some labels are already hard-coded; DPO display spelling differs from prompt | Do not guess a correction or copy those identities into fixtures; provide editable settings later |
| Workspace test content | “Lisp” record not inspected | No private workspace records read or deleted; title alone does not authorise deleting a live document |
| Digest preference | Already labelled “Preference only. Email delivery is coming soon.” but still editable | Avoid promising delivery; retain stored preference while disabling/relabeling the control |
| Creator tag | Settings requires 2–4 characters; migration allows one | Align after baseline and characterisation |
| Hours | “Approved hours” has no corresponding review state; month total omits year | Both R17 findings remain |
| Dependencies | An existing minimatch override still resolves within the audited affected range | Update the graph, not just add another unverified override |
| Runtime | CI uses Node 20; local tests use Node 24 type stripping | Pin and validate a single supported version in local setup, CI and deployment configuration |
| Recovery | Historical identity backfill assumes a specific production person; existing replay script skips that block | Prior replay was modified, not a pristine empty-database replay; preserve applied history |

R01, R07, R08, R10 and R11 are also still supported by source: board credential comparison lacks application throttling; Workspace switches replace content without a dirty guard; Office preview sends a signed URL externally; older DPO controls lack persistent labels; upload metadata failure returns without object cleanup. These have not received new authenticated browser reproduction. R12/R13/R18 need the broader failure/network/pagination harness. R14 remains unenforced pending DPO field approval. R19's unrelated OppScout review and Prisma verifier remain in place until their replacement is ready.

## Gate, conflicts and assumptions

- The prompt's “continue unless something blocks you” does not override “do not change anything until the baseline is recorded”. The authenticated baseline is incomplete; only evidence/tooling/docs were added.
- Local test tooling may be created without changing application behaviour. Existing synthetic fixtures are not accepted as full Supabase API proof.
- Read-only hosted metadata and aggregate queries were within the audit scope. No hosted writes, signup attempts, account changes or production deployment were made.
- Eight discovered roles form the current matrix. Future unrecognised roles must fail closed until deliberately included; recognised future staff roles can be added centrally without using `USING (true)`.
- R09's replay obstacle affects Phase 0, even though its final documentation is assigned to Phase 5. A documented schema-only baseline and separate repair workflow are needed earlier; existing applied migrations must stay byte-for-byte intact.
- Section 7 and the phase list order R01 differently. Follow the explicit Phase 1 list, prepare and test R01 before the dependency batch, and retain the existing board login until the user's decision.
- Guardian-policy widening is **admin-only**, despite general Hub settings allowing manager edits. DPO external-viewer control remains separate.
- No added feature ideas are proposed; the supplied catalogue is already substantial.

## Resume requirements and remaining decisions

Provide a healthy isolated Supabase runtime with Auth, PostgREST and Storage, then establish a reproducible schema baseline without production person records. Capture every required synthetic admin/volunteer route and run all eight-role direct API cases before Phase 1. The existing partial captures cannot substitute for that work. Supabase documents the local runtime workflow [here](https://supabase.com/docs/guides/local-development/cli/getting-started).

Later Hub inputs: name/address/contact; class days and times; closures; terms/cohort dates; capacity rules; real teaching roster; equipment details and first-check results; partner/source lists; consumable thresholds; guardian policy; notification test. No real roster names were invented.

Outstanding user decisions remain board account transition, guardian visibility widening, oversight provisioning and export scope, and DPO closure fields. They do not authorise production changes now. There are no new migrations or rollback SQL; rollback of this audit is removal/reversion of its tooling and evidence commit only.

**Release verdict: do not release this upgrade.** Phase 0 is incomplete; no new feature is claimed as built. After a separately approved release, verify signup policy, route/Data API access, restricted document previews, guardian audit events, seed idempotency/counts, capacity, enrolment notifications, physical-device delivery, restore procedure and all critical staff journeys.
