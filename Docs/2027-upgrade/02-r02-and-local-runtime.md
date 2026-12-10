# R02: trusted role provisioning and Docker-free verification

10 Dec 2026. Branch: `release/2027-upgrade`. R02 implementation commit: `5651f5d`. Local implementation only; no hosted mutations or deployment. The user waived screenshots for R02 only. No interface files changed, and the screenshot gate remains in force for later interface work.

## What changed

`20261210173954_r02_trusted_signup_roles.sql` replaces only `handle_new_user()` and restricts its direct execution privileges. It does not update existing rows, change tables/columns, or rewrite any of the 44 recorded migration files.

- `user_metadata.role` and nested attempts to impersonate app metadata cannot assign privileges. An ordinary new account receives `volunteer`.
- Trusted administrative scripts supply the initial role through `app_metadata.staffhub_role`, with an explicit allowlist of the eight current roles. Unknown or absent values default to `volunteer`.
- The Auth Admin API controls app metadata; users can edit user metadata. This separation follows [Supabase's user-management model](https://supabase.com/docs/guides/auth/managing-user-data).
- `profiles.role` remains authoritative after creation. Later edits to Auth metadata do not change it. Existing authenticated-admin and service-role profile updates continue to work.
- Display identity, profile initials, account type, colours, email conflict handling and dependent foundation triggers are preserved.

The seed script uses the extracted `provisionUser` helper and still performs its trusted profile upsert. Its roster, credentials/environment requirements, duplicate-email checks, existing-account IDs, ordinary password preservation and configured board-password behaviour remain the same. The intern provisioning script uses the same trusted metadata builder. Neither production provisioning command was executed.

Why supply the initial role through the administrative Auth call rather than create everybody as a volunteer and correct the profile later? Profile insertion also initialises notification settings and volunteer records. Initialising a manager as a volunteer would silently change those defaults. The trusted initial role avoids that regression. Fresh board accounts now start directly as `board_advisor`, avoiding the old transient volunteer foundation; existing board accounts are untouched.

Five existing fixture files now set protected app metadata explicitly. These are test-operator inserts into local `auth.users`, not a public signup bypass. No access assertion was relaxed.

## Verification

| Check | Result |
| --- | --- |
| Before-fix exploit regression | Reproduced on both repository-schema and hosted-schema-copy databases: untrusted `role=admin` created an admin profile |
| R02 SQL regression | Pass on both databases; each received the migration twice |
| Untrusted metadata | Ten role inputs, including admin/manager/DPO, unknown and blank, become volunteer; nested app-metadata spoofing ignored |
| Trusted provisioning | All eight roles receive the expected role, notification defaults and volunteer foundation |
| Existing accounts | Full synthetic profiles, preferences, notification settings and volunteer records unchanged by either application of the migration |
| Later metadata edits | Do not overwrite canonical profile roles |
| Trigger execution | Not directly callable by anonymous/authenticated users |
| Real local PostgREST | Eight-role own-profile read matrix passes; non-admin self-escalation denied; admin updates and service-role seed-style upsert succeed; anonymous reads denied; trigger RPC returns 404 |
| Node suite | 37 passed, including five new provisioning compatibility tests |
| Existing Hub SQL regression | Pass before and after R02 |
| Existing intern SQL regression | Same failure before and after: fixture updates protected fields while carrying intern JWT identity; not caused by R02 and not marked passed |
| Lint | 0 errors, 14 existing warnings |
| Type-check | Pass |
| Production build | Pass |

Evidence lives in `artifacts/2027-upgrade/r02`. Raw logs remain local under the existing log-ignore rule. JSON reports are versioned. No JWTs, passwords, service keys or production person records are included.

The database tests use native PostgreSQL **18.3**; the inspected host is **17.6**. The API test runs actual **PostgREST 16.8** with synthetic locally signed JWTs. Auth-row creation is exercised directly through SQL, not through a running GoTrue server. These checks prove the trigger, policies, grants and provisioning-call contract locally; they do not claim a hosted signup attempt, exact platform-version parity, or full Auth/Storage/browser acceptance.

The repository-schema baseline projects schema DDL from all 44 old migrations, explicitly omitting the named-person data repair in `20261026115500`. Applied history is unchanged. The separate current-host snapshot includes `public` and `hub_private`, no table data, and excludes the hosted outbound HTTP webhook and its arguments. Local Auth/Storage primitives and service grants are supplied for testing. This is a documented schema test baseline, not an unmodified full Supabase restore.

The old intern SQL fixture needs a separate correction: clear/switch the JWT identity when performing its trusted setup updates, then restore the intern identity before access assertions. Its existing failure should not be hidden by changing production guards as part of R02.

## Hosted state and signup discrepancy

See the [exact 44-version register and verified tables](03-hosted-migrations.md). The three additional recorded versions are:

1. `20261209140433_hub_teaching_programmes`
2. `20261209140436_hub_enrolment_workflow`
3. `20261209140438_hub_teaching_rotation`

The older review stopped at 41 versions through `20261128120000`; it is stale. The version table does not identify who applied the extra entries or establish their application time. Live Hub tables exist, but classes, learners, sessions and equipment remain empty. The live `hub_private` helper implementation also demonstrates that matching version counts do not prove identical schema definitions.

The user reports disabling hosted signup. The uncached settings request at **20:46 EAT on 10 Dec 2026** still returned `disable_signup=false` and `external.email=true` for the workspace-linked project `qrznspomvgcbcychpmsb`. Thus this check **does not confirm signup is disabled**. No registration was attempted, and no hosted setting was changed. Verify the intended project and the “Allow new users to sign up” control under Authentication / Sign In / Providers; email confirmation is a different control. The live function still trusts user-role metadata because this local migration has not been applied. [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration).

## Docker-free path

Nothing further needs installing for the R02 tests on this machine. Available:

- Node 24.13.0 and PostgreSQL 18.3 (`initdb`, `pg_ctl`, `psql`, `pg_dump`) already installed.
- PostgREST 16.8 Windows binary downloaded from the official release into `%LOCALAPPDATA%\NK-Management-tests\postgrest-16.8`. ZIP SHA-256 verified against the release metadata: `e78d098287053bd4cdc81158a96028f45257210a2509e4f47828c22ac648e750`.
- Fresh PostgreSQL cluster at `%LOCALAPPDATA%\NK-Management-tests\r02-pg18`, bound to `127.0.0.1:55439`. Synthetic data only, local trust authentication. It does not reuse or repair the damaged temporary cluster.
- PostgREST runs on `127.0.0.1:55441` only for its test and stops automatically. Its signing secret is random, in memory and never printed.

Run from the repository in PowerShell:

```powershell
.\scripts\2027\local-runtime.ps1 -Action Start
# Read-only capture; only needed to refresh the saved schema-only snapshot:
node scripts/2027/capture-linked-schema.mjs
node scripts/2027/prepare-r02-databases.mjs
node scripts/2027/test-r02-database.mjs --before
node scripts/2027/test-r02-database.mjs
node scripts/2027/test-r02-api.mjs
npm test
# The legacy intern fixture currently makes this command exit nonzero:
node scripts/2027/test-existing-sql.mjs
.\scripts\2027\local-runtime.ps1 -Action Stop
```

`prepare-r02-databases` creates new uniquely named local databases and never resets an existing one. `test-r02-database` applies R02 only to those local names. The local SQL helper fixes the host and port and strips inherited PostgreSQL connection variables. The schema capture is the only command above that connects to the host; it forces read-only transactions and copies no rows. Do not put live records into this local trust-auth cluster.

This is the simpler path for SQL and direct Data API validation. Authenticated screenshots can later use a synthetic local browser fixture, with its limitations stated separately. Full GoTrue/Storage integration is still a separate gate; no interface change is authorised by these database results.

## Release order and rollback note — not executed

1. Reconfirm signup policy and back up the current function definition through the approved release process.
2. Apply the single new migration after the 44 existing versions; retain the recorded history unchanged.
3. Use the updated administrative provisioning scripts with their existing server-only credentials. Verify on an approved test environment that all intended role defaults match before provisioning real accounts.
4. Verify public signup cannot choose a role, existing accounts still work, trusted updates are permitted, and the trigger is not a public RPC.

No destructive rollback is needed: existing rows/columns are untouched. If provisioning is blocked, keep public signup disabled, retain the security fix, and use the existing trusted service-role profile-upsert path. Do not restore the vulnerable user-metadata role assignment. Production application and any hosted verification that writes data still require explicit authorisation.
