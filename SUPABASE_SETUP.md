# Supabase setup and operations

This guide provisions the Phase 2 CMS foundation for local development, staging,
and production. Use a different Supabase project for each environment. Never
copy production content, administrator accounts, or service-role keys into a
developer project.

## Festival segment results follow-up

Apply `supabase/migrations/202612060015_festival_segment_results.sql` after
`202612050014_participant_deletion.sql` in development and staging before
deploying the segment results pages. The migration adds per-result draft and
published states, segment/category/class/team/tie fields, and an anonymous RLS
policy that reads only published results. It also makes previously published
archived festivals accessible by their direct URL; archived drafts remain
private. The admin festival editor can then save a result as Draft or Published.
No registration or payment data is created by this migration.

## 1. Create the project

1. Sign in to [Supabase](https://supabase.com/dashboard) with the club-owned
   account, not a student's personal account.
2. Create a project in the nearest suitable region and save the database
   password in the club's approved password manager.
3. In **Project Settings → API**, copy the project URL and publishable/anonymous
   key. Reveal the service-role key only when a trusted server-side operation
   needs it.
4. Keep separate development, staging, and production projects. Link each
   deployment only to its matching project.

Install the repository and Supabase CLI dependencies:

```bash
npm ci
npx supabase --version
```

For a hosted project, authenticate and link the repository:

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
```

If `supabase/config.toml` has not been created yet, run `npx supabase init` once
and review the generated configuration before committing it.

## 2. Configure local environment variables

Copy the example file and fill it locally:

```bash
cp .env.example .env.local
```

Required browser values:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_OR_PUBLISHABLE_KEY
```

Trusted server scripts additionally need:

```dotenv
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

The service-role key bypasses Row Level Security. It is used by the guarded
first-admin script and the super-admin invitation action. It must remain
server-only, must never receive a `NEXT_PUBLIC_` prefix, and must not be logged,
committed, or exposed to a browser bundle. Store it only in `.env.local` and the
deployment platform's encrypted server environment.

## 3. Apply migrations

Review pending migrations before applying them:

```bash
npx supabase migration list
npx supabase db lint
npx supabase db push --dry-run
npx supabase db push
```

For the local Supabase stack:

```bash
npx supabase start
npx supabase db reset
```

The baseline migration is
`supabase/migrations/202608310001_phase_2_cms.sql`. It creates the content
tables, administrator profiles and roles, audit records, Row Level Security,
and Storage buckets.

The follow-up migration
`supabase/migrations/202608310002_media_workflow_hardening.sql` enables safe
staging cleanup and prevents contributors from publishing media metadata. Apply
both migrations in filename order before using the browser Media Library.

The public-form migration
`supabase/migrations/202608310003_secure_public_submissions.sql` replaces
direct anonymous submission-table inserts with validated Contact and Join RPCs
and a pseudonymous five-submissions-per-hour rate limit. Apply it before
enabling the public forms.

The contact-settings migration
`supabase/migrations/202608310004_public_contact_settings.sql` creates the
editable public contact record and permits anonymous visitors to read only that
single setting. Apply it before using `/admin/settings/contact`.

Normally, applied migrations are immutable. For the October 2026 permission
review, the table-creating migrations also record explicit, least-privilege
ACLs so fresh installs do not rely on Supabase's former default grants.
**Existing databases must apply only the new forward migration below**, not
rerun the edited baseline or recreate existing policies.

### October 30, 2026: explicit Data API permissions

[Supabase's announced change](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically)
removes automatic API grants for newly created public tables. Existing grants
are not a replacement for explicit permissions in replayable migrations.
Apply `supabase/migrations/202610210008_explicit_data_api_permissions.sql`
after migrations 001–007. If using the Dashboard SQL editor, create a **new SQL
query**, paste the complete 008 file, and run it once. It changes ACLs only:
no content deletion, policy replacement, Auth changes, or Storage changes.

There are two independent permission checks:

- **GRANT** allows a database role to attempt an operation on a table, column,
  sequence, or function. Without it the Data API returns permission denied.
- **RLS** then determines which rows that operation may read or change.
  `authenticated` is a PostgreSQL role, not an editor authorization level:
  policies consult the active profile's `super_admin`, `editor`, or
  `contributor` role. Granting UPDATE does not let a contributor publish.

Final explicit ACLs after all eight migrations (`S/I/U/D` mean
SELECT/INSERT/UPDATE/DELETE):

| Tables | anon | authenticated (also subject to RLS) | service_role |
| --- | --- | --- | --- |
| festivals, activities, achievements, magazines, executive_panels | S | S/I/U/D | S/I/U |
| notifications | S | S/I/U/D | None |
| festival_segments, festival_schedule_items, festival_results, organizations, festival_organizations, executive_members | S | S/I/U/D | None |
| media_assets | S | S/I/U/D | None |
| profiles | None | S; U of display_name, role, is_active only | S/I/U |
| contact_submissions, join_submissions | None | S/D; U of status, admin_notes only | None |
| science_club_applications | None | S/D; U of status, admin_notes only | None |
| site_settings | S | S/I/U/D | None |
| audit_logs | None | S | I |
| submission_rate_limits | None | None | None |

Why these permissions are necessary:

- Anonymous content reads are limited to published, non-future root records;
  normalized children/organizations require a published owning festival/panel.
  Media metadata requires published status and `cms-public`. Settings expose
  only `public_contact`. No private submissions, profiles or audit rows are
  anonymously readable or writable.
- Authenticated CMS operations remain governed by existing RLS: contributors
  may create/edit drafts, editors may publish and manage normalized children,
  and only super admins delete root content/media or manage profiles. Private
  submissions are reviewer-readable/updatable and super-admin-deletable.
  Audit logs are read-only for editors/super admins. Inactive/non-admin
  accounts cannot gain editorial rights merely by signing in.
- Contact/legacy Join submissions use `submit_public_contact` and
  `submit_public_join` (EXECUTE for anon/authenticated), not direct INSERT.
  Migration 003 intentionally revokes the baseline's historical INSERT grant.
  Do not restore it: doing so bypasses the rate-limited entry points.
- New membership applications use the server-only
  `submit_science_club_application` RPC (EXECUTE for service_role only).
  SECURITY DEFINER functions write submissions/rate limits as their owner,
  so their callers need **no direct table grants**.
- Explicit service-role table access is limited to first-admin profile
  lookup/upsert, the five-table initial content importer (upsert plus returned
  IDs), and appending bootstrap/removal audit records. Routine admin CRUD
  continues using the administrator's JWT and RLS. The service role bypasses
  RLS, so never use it to test editor/contributor restrictions.
- `audit_logs.id` is the only serial/identity sequence. Only service_role gets
  USAGE for trusted direct audit inserts; audit triggers run as owner and need
  no anon/authenticated sequence grants. UUID-generated IDs need no sequences.

No blanket `GRANT ... ON ALL TABLES/SEQUENCES` or new default privileges are
installed. The forward repair revokes legacy/default ACLs only on these 20
application tables and the audit identity sequence, leaving unrelated tables
alone. Existing function EXECUTE permissions and every RLS policy are retained.

### Permission regression checks

On a **disposable local database only**, once the CLI and Docker are configured:

```bash
npx supabase start
npx supabase db reset --local
psql 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' \
  -v ON_ERROR_STOP=1 -f supabase/tests/data_api_permissions.sql
```

The SQL suite checks the full 20-table ACL matrix, RLS enablement, protected
columns, sequence/RPC permissions, anonymous publication filtering and form
RPCs, contributor restrictions, editor publication/review, super-admin
deletion/profile updates, and the server-only application RPC. Test fixtures
are rolled back. Do not run against production or use `db reset --linked`.
Connection details/port above are local defaults; use your local stack's port.

The source-only checks need no database or credentials:

```bash
node --test tests/database-permissions.test.mjs
```

Finally smoke-test the REST-backed website: published pages versus draft/future
URLs; Contact and Join success/rate limiting; and admin create/edit/publish,
review/delete, media operations and invitation/role changes using separate
contributor, editor and super-admin sessions. SQL impersonation checks do not
replace this deployed HTTP/session verification.

### Verify the migration

In the SQL editor, confirm that every exposed table has RLS enabled:

```sql
select schemaname, tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```

Then test through the REST API with the anonymous key, not through the SQL
editor, because the SQL editor and service-role client bypass RLS. Anonymous
requests must see only rows whose `status` is `published` and whose
`published_at` is not in the future. They must never read profiles, audit logs,
drafts, or form submissions.

## 4. Storage buckets

The migration creates both buckets automatically:

| Bucket | Visibility | Purpose | Limit |
| --- | --- | --- | --- |
| `cms-staging` | Private | Unreviewed administrator uploads | 25 MiB |
| `cms-public` | Public | Approved public images and PDFs | 25 MiB |

Allowed MIME types are JPEG, PNG, WebP, AVIF, and PDF. Do not add SVG or HTML
uploads without a sanitization pipeline.

The public bucket is intentionally suitable only for already approved assets:
anyone who knows an object URL can fetch it regardless of the corresponding
`media_assets.status`. Upload to `cms-staging`, validate the actual file
signature, dimensions, size, malware/document safety, rights, and alternative
text, then promote an immutable UUID-named object to `cms-public` during the
publish operation. Do not overwrite a published path.

The admin Media Library now performs file-signature validation, uploads to the
private staging bucket, and lets an editor or super administrator promote an
immutable UUID-named copy to `cms-public`. Before production, verify that
contributors cannot upload directly to `cms-public` or publish media metadata.

## 5. Import the Phase 1 content

The TypeScript importer reads the current arrays in `src/data`, builds the root
rows expected by the migration, and preserves each complete public view model
inside the `data` JSON column. It deliberately reconstructs executive records
from public fields only and refuses committee phone, college-number, shift, or
signature keys.

Preview the deterministic plan without credentials or writes:

```bash
npx tsx scripts/seed-supabase.ts
```

Apply it to local Supabase:

```bash
node --env-file=.env.local --import tsx scripts/seed-supabase.ts --apply
```

A hosted project requires a second explicit acknowledgement:

```bash
node --env-file=.env.local --import tsx scripts/seed-supabase.ts --apply --confirm-remote
```

The importer upserts by slug, so an interrupted initial import can be rerun.
After editors begin changing content in the CMS, do not rerun it against that
environment: an upsert intentionally refreshes matching rows from `src/data`
and can overwrite editorial changes. Take a backup and verify media consent,
prototype provenance, links, and contact details before a production import.

## 6. Create the first authorised administrator

Public registration must remain disabled. In **Authentication → Providers →
Email**, disable open sign-up. Future administrators should be invited or
created by authorised club leadership and then activated by a super admin.

After the first super administrator exists, `/admin/users` can send an
invitation and select its intended role. The role activates only after the
invited Auth identity accepts the one-time link. New invitees create a password
at `/auth/set-password`; an existing Auth user keeps their password. Both sign
in at `/admin/login`. The running environment needs
`SUPABASE_SERVICE_ROLE_KEY` and `NEXT_PUBLIC_SITE_URL`; Supabase Auth SMTP is
configured in its dashboard, separately from participant email variables.

For the first account only, set temporary local values:

```dotenv
INITIAL_ADMIN_EMAIL=authorised-address@example.com
INITIAL_ADMIN_PASSWORD=TEMPORARY-STRONG-PASSWORD
INITIAL_ADMIN_NAME=Authorised Administrator
ALLOW_INITIAL_ADMIN_BOOTSTRAP=true
```

Run the guarded one-time bootstrap:

```bash
node --env-file=.env.local --import tsx scripts/bootstrap-admin.ts
```

The script:

- refuses to run unless `ALLOW_INITIAL_ADMIN_BOOTSTRAP` is exactly `true`;
- refuses to run if an active super admin already exists;
- creates and confirms the Auth user if necessary;
- activates its profile with the `super_admin` role; and
- does not change the password of a pre-existing Auth user.

Immediately after success:

1. Remove `INITIAL_ADMIN_PASSWORD` from `.env.local` and every secret store.
2. Set or remove `ALLOW_INITIAL_ADMIN_BOOTSTRAP` so it is no longer `true`.
3. Remove the remaining `INITIAL_ADMIN_*` values.
4. Restart local processes and redeploy hosted environments.
5. Sign in, change the temporary password, and verify the audit entry.

Never paste a real password into SQL, source code, an issue, or a chat message.

## 7. Roles and account lifecycle

| Role | Intended access |
| --- | --- |
| `super_admin` | Administrators, all content, publication, deletion, audit, and recovery |
| `editor` | Create/edit/publish content and review submissions; no administrator management |
| `contributor` | Create and edit permitted drafts; no publish, unpublish, or delete |

Deactivate a departing administrator in `profiles.is_active` before revoking
sessions. Do not delete the audit history. Review active accounts and roles at
each executive handover.

The baseline policies prevent contributors from changing published root rows,
editing normalized festival/panel relationships, or uploading directly into
the public bucket. Re-test those negative cases with a real contributor session
after every policy migration; do not rely on the dashboard hiding controls.

## 8. Invitation email, redirect URLs and MFA

Apply `supabase/migrations/202612120024_admin_invitations.sql` after migration
`202612090023_registration_confirmation.sql` before enabling the new invitation
screen. It creates a private, service-role-only invitation ledger; neither anon
nor authenticated users receive table permissions. New profiles remain inactive
until the intended Auth identity accepts the one-use link and, for new accounts,
sets a password. Pending, accepted, expired and revoked states appear at
`/admin/users`. Revocation prevents the website from accepting a link, even if
Supabase has not yet expired its Auth token.

Set `NEXT_PUBLIC_SITE_URL` to the **public production** HTTPS origin for real
invitations. The application builds its `/auth/confirm` link from this value,
not from an incoming Host header. The production domain must be reachable
without Vercel Deployment Protection. Do not invite people to a protected
Preview deployment; use a deliberately accessible staging origin and test
accounts for staging. Supabase Auth sends one invitation email using the SMTP
provider configured under **Authentication → Emails → SMTP Settings**.
Participant confirmation email delivery is handled by the website's Resend API integration, not Supabase Auth SMTP. In Vercel, set the server-only `RESEND_API_KEY` and `REGISTRATION_FROM_EMAIL` values. The sender should be `DRMC Science Club <contact@drmcsc.org>`. Supabase Auth email settings and templates remain unchanged.
The invitation record and role
activation remain server-only. Set Supabase Email OTP Expiration to **at least
3600 seconds** to match the website's 60-minute invitation window.

Password reset also uses Supabase Auth SMTP. Set the Invite user, Magic link or
OTP, and Reset password templates exactly as described in
[docs/ADMIN_AUTH_EMAIL_TEMPLATES.md](docs/ADMIN_AUTH_EMAIL_TEMPLATES.md).
The custom recovery template calls the site's server callback; the default
Supabase recovery link is also accepted through the browser session path.
Resetting a password never activates an administrator role.

In **Authentication → URL Configuration** set:

- Site URL: `https://www.drmcsc.org`;
- production Redirect URLs: `https://www.drmcsc.org/auth/confirm` and `https://www.drmcsc.org/auth/reset-password`;
- temporarily retain `https://drmcsc.org/auth/confirm` and `https://drmcsc.org/auth/reset-password` for previously issued emails;
- local Redirect URLs, when testing Auth locally: `http://localhost:3000/auth/confirm` and `http://localhost:3000/auth/reset-password`.

Add staging separately. Never use a wildcard broader than the deployment
provider requires.

The current admin invitation action uses Supabase's Invite user template for
new Auth users and its Magic link template for existing Auth users. It does not
send a second participant confirmation email through the website's Resend API.
The older `/auth/invite` route cannot activate an administrator; recipients of
older links should request a new invitation.

Add local, staging and production `/auth/confirm` and `/auth/reset-password`
URLs to the Supabase Auth redirect allowlist. The Supabase Site URL should be
the canonical public production origin. Test link delivery and destination
with controlled accounts before operational use.

Supabase MFA can be enabled later without bypassing Auth. First add enrolment,
challenge, recovery, and lost-device procedures; then require Authentication
Assurance Level 2 for sensitive server mutations and super-admin actions. Test
recovery with two authorised adults before enforcing it in production.

## 9. Deployment sequence

### Festival email verification and cards (migration 016)

Apply `202612060016_registration_email_claims.sql` **after 015** in a staging
project first. It keeps historical rows, marks them `legacy_review`, and adds
an active email claim for each newly submitted individual, leader, and member.
The claim is unique by festival + segment + normalized email. Category is not
part of that key. Pending claims expire after 24 hours; new submissions release
expired claims while retaining cancelled history. Admins can cancel a team or
individual from Participants → Operations. Existing hard-delete remains a
separate super-admin action. Rows with missing or duplicate legacy email need
manual review; authorized editors can call the role-checked
`registration_email_claim_conflicts()` function, and the Participants page
shows a review count. Do not mark legacy addresses verified without proof.

The public lookup uses Supabase Auth email OTP/magic links for **participant
email verification**, separate from administrator role approval. Enable email
sign-in and public Auth user creation for the participant flow; Auth users do
not get admin access without an active administrator profile. Configure custom
SMTP in **Authentication → Emails → SMTP Settings** with a sender address/name,
the provider's SMTP host and port, username, and provider-issued SMTP password
or app password. Keep that password in Supabase settings, never in the website
repository or a `NEXT_PUBLIC_` variable. Test a real delivery and check the
Supabase Auth logs. Set `NEXT_PUBLIC_SITE_URL` to the exact deployed
origin. Add both local and production
`/festival-registration/confirm` URLs to **Authentication → URL Configuration →
Redirect URLs**. Update **both** **Authentication → Email Templates → Confirm
sign up** and **Magic Link**. New email addresses receive Confirm sign up;
existing Auth users receive Magic Link. In each template use
`<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=email">Verify my email</a>`
so the one-time token reaches the server confirmation route. The route also
accepts an Auth PKCE `code`. Configure Auth's email OTP expiration and rate limits
for send, resend and verification attempts; test delivery from real inboxes.
The app never treats a send request as proof of delivery or ownership.

Run a staging acceptance check before publishing this migration: register an
individual and team, verify each email separately, reject and expire test
teams, try duplicate emails across online and paper entry, cancel and retry,
and print both A4 cards. Use synthetic test contacts only. The prior app
version is incompatible with the required-email database trigger, so deploy
the matching app version in the same release window.

### One featured festival (migration 017)

Apply `202612060017_single_featured_festival.sql` after 016. It keeps the
most recently published currently featured festival (ties by slug), clears
other festival feature flags, and makes future featured selections replace the
old one in the same database transaction. Only published festivals may be
featured. The homepage already queries published festivals newest first, so
this matches its existing selection order. Festival content and publication
states are not removed.

### Festival registration status and Dhaka times (migration 018)

Apply `202612060018_dhaka_registration_times.sql` after 017. It updates the
existing registration RPC to interpret stored date/time values without an
offset in `Asia/Dhaka`; timestamps with `Z` or an explicit offset keep their
instant. The CMS now saves new festival and registration times as UTC instants
based on the Dhaka clock. No registration rows or festival dates are rewritten.

New festivals start in the **Upcoming** phase, which may still accept open
registration. For a festival created before this fix, check **Admin → Festivals
→ Edit → Festival phase**. If its page incorrectly says Completed, change that
phase to Upcoming or Ongoing and save. Leave genuinely completed festivals as
Completed. Opening registration never deletes published results; the segment
cards return to Register when the festival is active and the window is open.

### Homepage mentors (migration 020)

Apply `supabase/migrations/202612070020_homepage_mentors.sql` **after migration
019** in a disposable local or staging database before opening
`/admin/settings/mentors`. Do not run it against production as part of a local
feature test. It creates three empty draft positions and keeps the homepage
section disabled by default; it does not add real names, quotes, or photos.

Editors and super admins can manage **Admin → Homepage Mentors**. Uploads first
enter the existing private `cms-staging` bucket; publishing an entry validates
and copies its image into `cms-public`. Anonymous visitors can select only
published mentor rows, and can read only the section's enabled flag from
`site_settings`. Table GRANTs permit the operation; RLS policies enforce the
publication and administrator-role checks. Older portrait objects are retained
when replaced or removed, because other content may still reference them.

Publish complete entries, then enable the section to make it appear on the
homepage. No extra environment variables are required beyond the existing
Supabase and media-library configuration.

Migration `202612070021_mentor_long_quotes.sql` follows 020. Apply it in local
or staging before saving long mentor messages. It raises the quote limit from
280 to 10,000 characters without changing existing entries. The homepage card
shows a five-line excerpt; its detail page displays the full message.

1. Back up the target database and record the current migration version.
2. Apply and test migrations in development, then staging.
3. Run anonymous, contributor, editor, and super-admin authorization tests.
4. Run the seed only for the initial controlled import.
5. Verify every supplied asset's permission and every prototype record.
6. Configure encrypted deployment secrets and exact Auth redirect URLs.
7. Deploy the application, run smoke tests, then enable editorial access.
8. Promote the same reviewed migrations to production; never point a preview
   deployment at the production database.

Application rollback and database rollback are separate. A backwards-compatible
schema lets the prior application release be redeployed safely. If a migration
changes data destructively, restore the pre-deploy backup or ship a reviewed
forward repair migration; do not improvise a production `DROP` script. Seeding
has no automatic production rollback because it upserts content—restore the
backup or archive the specifically reviewed seeded rows.

## 10. Known pre-production checks

- Prove contributors cannot unpublish content through a direct REST update.
- Prove contributors cannot mutate normalized festival or executive child rows.
- Prove only editors/super admins can promote objects to `cms-public`.
- Confirm `site_settings` changes create an audit entry keyed by `key`.
- Verify the public Contact and Join rate limit from the deployed environment,
  and add a managed CAPTCHA if traffic or abuse levels require stronger bot
  resistance.
- Confirm backup/restore, admin recovery, media consent, and data-retention
  owners in writing.

See [docs/CMS_HANDOVER.md](docs/CMS_HANDOVER.md) for the operational handover
checklist.

## Achievement date precision migration

Apply `202612120025_achievement_date_precision.sql` after
`202612120024_admin_invitations.sql` in development and staging first. It adds
nullable achievement month/day/display-order fields, marks existing records
whose year is genuinely unknown as historical, and enforces a year for new
published rows. It backfills only explicit `data.year`, `data.month`,
`data.day`, and `data.displayOrder` values when valid; no date is guessed from
media, timestamps, or the current year. Existing full dates remain full dates;
year-only entries remain year-only, and unknown-year records remain unknown.
The existing achievement GRANTs, RLS policies, IDs, and content are preserved.
Do not apply the migration to production as part of local verification.

## Segment-linked festival schedules

Apply `supabase/migrations/202612250001_segment_linked_schedule.sql` in migration order before deploying the schedule editor. It adds start/end timestamps and period type to the existing schedule table. It also copies existing segment UUIDs into festival JSON using exact `(festival_id, slug)` matches. Existing schedule rows and registrations remain intact. No new grants or RLS policies are required; the existing table permissions still apply.

After applying it in staging, review legacy schedule entries that could not be linked:

```sql
select f.slug as festival, day->>'date' as schedule_date,
       item->>'title' as entry_title, item->>'segmentSlug' as legacy_slug
from public.festivals f
cross join lateral jsonb_array_elements(coalesce(f.data->'schedule', '[]'::jsonb)) day
cross join lateral jsonb_array_elements(coalesce(day->'items', '[]'::jsonb)) item
where coalesce(item->>'segmentSlug', '') <> ''
  and coalesce(item->>'segmentId', '') = '';
```

Open each reported festival in Admin and select the correct segment in its schedule, or mark the item as festival-wide. Do not assign a segment based on a similar title alone. Test a saved schedule on staging before applying the migration and application release to production.

## Temporary festival submissions

Apply `supabase/migrations/202612260001_pending_festival_registration.sql` after the segment-linked schedule migration in staging, then verify an individual and a team registration before releasing the matching application code. New online submissions are stored in private pending tables for at most 24 hours. They receive a registration number and enter participant lists only after every required email code is verified. The final registration and duplicate check run in one database transaction. Existing confirmed registrations and their numbers are unchanged.

The migration schedules hourly deletion of expired pending submissions when `pg_cron` is already enabled. Check for the job with:

```sql
select jobname, schedule, active from cron.job
where jobname = 'prune-pending-festival-registrations';
```

If the `cron` schema is unavailable, enable the Supabase `pg_cron` extension and schedule `select public.prune_pending_festival_registrations()` hourly before accepting live submissions. The application also deletes expired attempts when a new submission arrives, and expired attempts cannot be confirmed. Do not manually remove rows from `festival_registrations` to clear a pending attempt; old numbered, unverified rows are released only during a successful replacement confirmation.
