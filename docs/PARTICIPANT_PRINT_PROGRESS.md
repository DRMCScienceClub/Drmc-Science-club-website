# Participant printing checkpoint

Blank-sheet spacing follow-up: the A4 preview had a fixed 24-row maximum and left a large unused area above its footer. The blank-sheet form and server validation now default to and allow up to 36 rows per page; filled participant-list pagination is unchanged. The 36-row boundary check, five participant tests, lint, typecheck and production build passed. Headless Firefox could not render the synthetic print fixture in this workspace because its Snap runtime could not create the required mount namespace, so a final browser print preview at A4/100% remains the visual acceptance check. No database migration is needed.

Homepage festival follow-up: the section heading and introduction were hard-coded independently of the selected card. All featured-section content now uses the selected public festival. Among featured published rows the newest publication wins, with ascending slug as a tie-breaker. If none are marked featured, the first published row in the same order is used. Festival saves, publication changes and deletions use the existing content:festivals tag expiry and homepage path revalidation. Local synthetic homepage renders verified switching between two records, absent metadata and an empty list; lint, typecheck and production build passed. No database migration required.

1. Blank branded sheets — implemented; authenticated deployment smoke test pending.
2. Festival registration — private schema and service-only registration RPC prepared in migration 009. UUID references, source tracking, scoped duplicate protection and retry keys. Next milestone: connect the festival page and verify.
3. Participant lists — search, filters, pagination and printing selected/all filtered rows.
   Stage 3 milestone: verified Stage 1 sheets and Stage 2 schema in the working tree. Migration 010 adds column-limited reviewer reads and captures a cross-segment participant key and optional team for new registrations. Prior individual identities cannot be reconstructed reliably.
4. Operations — per-segment attendance, handwritten entry, duplicate checks and final permissions/print verification.
   Stage 3 directory milestone: protected /admin/participants reads safe columns through the user's session in cursor batches. Search, filters, sorting, 25-row pagination and both print modes use the same snapshot. Filled sheets reuse the Stage 1 header/table/footer and print button. Verification pending.

Inspection: clean main branch. Admin dashboard uses AdminShell and active profile roles. Festivals have root JSON segments and normalized festival_segments; club membership applications are separate. No participant table or existing participant print workflow found. Both supplied PDF references visually inspected. Reuse club PNG; crop official crest from universal template. Next: implement protected configuration and preview. No DB setup.
Milestone: dashboard link, server role gate, live festival/segment selector and bounded print options implemented. Next: render and verify A4 preview.

Final milestone: configuration at /admin/registration-sheets and protected /preview child route complete. Both call requireRole before querying festivals using the session client. Printing is read-only. Changed src/app/admin/page.tsx, public/images/brand/drmc-college-crest.png and the registration-sheets directory (configuration, options, source, page, sheet component/CSS, preview page and print button).

Checks passed: npm run lint, npm run typecheck, npm run build, database permission source tests, and synthetic component/validation checks for 1 and 2 pages, maximum rows, continuous numbering, both logos, blank metadata and rejected parameter limits. Firefox printed the actual sheet component and its CSS with synthetic long titles to two temporary PDFs. Inspected rasterized output: 1 and 2 A4 pages respectively, 24 rows each, wrapped titles, visible footer and no trailing sheets.

Manual setup: use an existing editor/super-admin account and a festival with segments. Print A4 portrait at 100%, browser headers/footers off. Remaining manual verification: signed-in workflow, contributor denial and full-site dark-theme preview on staging. Browser PDF fixtures exercised the sheet in isolation.

Stage 2 implementation complete; database acceptance pending. Festival detail page displays the new form when registration is open, within its dates, without an external registration URL. Submit one individual per segment. The identity check uses normalized participant name and email with a server-keyed hash; only the hash is persisted. Shared email addresses can register distinct names. Changing the signing key changes duplicate fingerprints. Stage 4 will handle on-spot entry.

Changed the festival page, registration-form.tsx and registration-action.ts, migration 009, the migration inventory test, and supabase/tests/festival_registration.sql. Lint, typecheck, production build, three existing permission source tests and diff whitespace checks passed. No local Supabase or psql available to run the transactional SQL suite. Manual setup: apply 009 after 008 in staging, execute the rollback-only registration test there, and confirm the public form, a retry and a duplicate against a published open test festival. The existing server-only service key is required.

Stage 3 implemented. The directory fetches an authorized snapshot in batches and paginates it locally; both print choices use that same snapshot. Team counts distinguish festival, institution and normalized team name. Unique participant counts use linked name/email identities. Rows created before 010 may have unknown identities. Optional team entry records one team member per segment registration.

Changed: admin participant page, directory and model, admin navigation, shared sheet component/CSS, festival registration form/action, migration 010 and tests/participants.test.ts.

Verification: lint, typecheck, production build, three participant tests and three database-permission source tests passed. Invoked the actual Participants page with synthetic signed-out and contributor sessions: both were denied before any registration query. Generated a synthetic two-page A4 Firefox PDF from the sheet component, confirmed both event headings and page totals, and inspected page 2 with maximum-length names, teams and institutions. Both logos, serials 15–16, empty checkboxes and blank remarks were visible.

Manual setup: apply 010 after 009 on staging before testing the updated registration form and directory. Live Supabase RLS and real-session acceptance remain pending; no local Supabase stack or PostgreSQL client configured. No production migrations, commits, pushes or deployment performed.

Next unfinished development task: Stage 4 per-segment attendance and admin transcription of handwritten registrations with sheet/row references and duplicate warnings.

Stage 4 database milestone: migration 011 adds segment-registration attendance, private remarks, revision checks and unique paper sheet/serial references. Authenticated RPCs verify the active editor/super-admin role before mutation. Next: connect the admin workflows.

Operations UI milestone: the directory links to attendance by registration ID and a paper-entry form. Notes are fetched on the detail route only. A possible name/institution match requires explicit confirmation; a reused paper row is always blocked. Next: permissions, regression and print checks.

Stage 4 implemented. Changed the participant directory/model/page, added participants/operations/{page,forms,actions}, and added migration 011. Lint, typecheck, production build, six existing participant/permission source tests and diff whitespace checks passed. An isolated PGlite PostgreSQL instance with synthetic auth/role fixtures applied migrations 009–011. Checks passed for anonymous/contributor denial, editor transcription, paper-row reuse, duplicate warning/confirmation, revision conflicts, cancelled registrations and direct update denial. A rendered volunteer sheet omitted private remarks and stored attendance while retaining its blank checkbox.

Manual acceptance remains: apply 011 after 010 in staging; use real editor and contributor sessions to verify the form, duplicate warning, and attendance refresh end to end. Paper-only entries have no verified cross-event identity. Production and Git history were untouched.

Segment registration upgrade: inspected the festival route, submission RPC chain and row-based attendance/printing. Added explicit individual/team/closed configuration to the existing segment JSON editor. Existing free-text team sizes are not inferred.

Implementation milestone: each segment card links to /festivals/[slug]/register/[segmentId]. The dedicated page validates the festival, segment, dates and rules. Migration 012 wraps the existing leader registration RPC and inserts remaining members in the same transaction. Every member keeps a registration ID and attendance row. A shared leader ID groups mixed-institution teams; private optional emails are excluded from directory and print reads.

Database verification: synthetic PostgreSQL fixtures exercised individual registration, mixed-institution teams, all emails blank, invalid email rejection, min/max enforcement, idempotent retries, altered retry rejection, closed/mismatched segments, editor roster reads and blocked contact-email reads. Existing participant pagination/printing and permission source tests passed.

Final checks: lint, TypeScript and production build passed. Firefox exercised the actual form with compiled CSS and a synthetic submission handler at narrow (500 CSS px) and desktop (1280 px) widths in light and dark themes; no horizontal overflow, and adding/removing members respected the tested 2–3 limits. Browser-to-hosted-Supabase acceptance remains a staging check. Apply migration 012 after 011, configure the segment mode/limits in Admin → Festivals, and use an open, published staging festival to try the complete flow. Optional repeatable SQL smoke check: supabase/tests/segment_registration.sql. No production changes.
Configuration follow-up: the incomplete state is reached for an open internal segment without individual mode or a valid team mode and numeric limits. The old page displayed teamSize prose even in that state. Root festival JSON is read by both the editor and the public query; 012 handles submission after the form is shown. New team rows previously displayed fallback bounds of 2 even when their serialized values were missing. The editor now flags incomplete rows, requires explicit limits, and validates configured modes on save. Festival cache entries expire on save. Cards and forms share registration-state checks. No new migration.

Checks: lint, typecheck, build and participant regressions passed. Synthetic PostgreSQL save/read, roster submission, editor reads and role restrictions passed; separately rendered the public route with incomplete, configured and closed fixtures. A signed-in CMS-to-public browser round trip remains unverified. No production settings inspected or changed.

Registration classes and readable numbers: migration 013 adds a unique, immutable registration number backed by an atomic PostgreSQL sequence. Existing rows are backfilled without changing UUIDs or recorded class/category. `UNK` means class not recorded; `N` means no recognized category. New segments require explicit eligible classes and optional category-to-class mappings; no class/category boundary is inferred. University is a separate option. Team members each keep their own class, category and number. Manual entry uses the same saved eligibility rules. The admin directory and filled sheets use readable numbers; UUIDs remain internal for attendance and linking.

Migration/setup: apply 013 after 012 in a staging Supabase project, then configure each open segment's eligible classes, category mappings (if used), and mixed-class team policy in Admin → Festivals. Do not infer these from the existing free-text category or team-size fields. Existing segments without settings will show registration setup incomplete until an authorized editor saves their rules. Run `supabase/tests/registration_classes_numbers.sql` against staging; it rolls back its fixtures. No production migration or deployment was run here.

Local verification: lint, typecheck, participant/permission tests and production build passed. An isolated PGlite database applied migrations 009–013 and verified legacy backfill, individual and mixed-class team numbers, stable retry IDs, invalid class/category rejection, manual entry and unique member numbers. Browser-to-hosted-Supabase acceptance and printed A4 visual checks remain staging tasks.

Participant administration follow-up: super admins can delete a single registration from the protected directory after confirmation. Migration 014 adds an audited, role-checked RPC; no direct DELETE grant is given to browser roles. If a team leader is deleted, a remaining member becomes the team anchor so the others stay registered. The directory search explicitly accepts readable registration numbers. Festival segment settings now provide Select all and Clear controls for eligible classes and for each enabled category. Apply migration 014 after 013 in staging before using Delete. Local PGlite verified editor rejection, leader deletion, retained team links and an audit entry. No production migration or deletion was performed.

Festival results follow-up: migration 015 extends the existing festival results table with per-result publication, segment, category, class, team and tie fields. Closed/deadline-expired/completed segment cards lead to a dedicated results page; upcoming and incomplete registrations keep their status route. Draft rows are kept out of public festival JSON and blocked by result RLS. Previously published archived festivals remain reachable by direct URL, while archived drafts remain private. Synthetic PostgreSQL tests passed for legacy segment mapping, archived publication proof, anonymous result visibility, and completed online-registration rejection. No migration or deployment was applied to a hosted project.

Registration card/email milestone: migration 016 adds required emails for new online and paper entries, segment-scoped active email uniqueness, pending/verified/expired claims, a 24-hour pending window and role-checked cancellation. Historical rows remain `legacy_review` for authorized inspection. Supabase email OTP is used for each participant's ownership proof and team-place acceptance. The verified-email lookup never exposes entries to anonymous searches; a team card becomes available only after every member verifies. A compact A4 card uses the existing college and club logos. Disposable PGlite checks covered migration parsing, unique index enforcement, email case and plus-address handling, successful retries, cross-segment registration, member conflict rejection, anonymous lookup denial, pending-card denial, and verified team-card access. The staging SQL fixture covers the real RPC chain but was not run against hosted Supabase. Hosted SMTP, Supabase Auth configuration, end-to-end email delivery, concurrent-client race testing, and browser print checks remain required before production use.

Registration lookup replacement (migration 019): the public lookup previously read the current Supabase Auth session, so a signed-in administrator saw their email and records; its magic-link request also created or changed an Auth session. The new page always starts with an email form. A server-only six-digit code, 10-minute expiry, five-attempt limit, one-minute resend cooldown and hourly email/IP limits protect lookup. A successful code creates a 20-minute, HttpOnly lookup grant scoped to that email. Search another email revokes it. Cards, status updates and roster reads now use this grant; the old participant Auth RPC grants are revoked. Supabase administrator authentication is untouched. New registrations no longer request Auth magic links. Apply 019 only after 018 in staging, configure `REGISTRATION_LOOKUP_SECRET`, `RESEND_API_KEY`, and `REGISTRATION_FROM_EMAIL` as server-only variables, then run `supabase/tests/registration_code_lookup.sql`. This flow has not been exercised against a hosted Supabase project or a live email provider; browser delivery, admin-session isolation and team-card printing remain staging acceptance checks. No production migration or deployment was performed.

Local checks for the replacement: lint, typecheck, production build, database-permission source checks and participant source checks passed. The SQL smoke test covers invalid, expired, reused and over-attempted codes, missing registrations, expired grants and unowned cards, but could not be executed here because the Supabase CLI and `psql` are unavailable. A live browser test in staging is still required for signed-out and signed-in admin visits, mixed team lookups, and email delivery.

Email delivery update: participant confirmation and resend now use the server-side Resend API, configured through `RESEND_API_KEY` and `REGISTRATION_FROM_EMAIL` (recommended value: `DRMC Science Club <contact@drmcsc.org>`). The server reports success only after Resend returns an accepted email ID and the existing delivery-recording RPC succeeds. Supabase Auth mail configuration remains separate and unchanged. Live Resend delivery has not been tested.

Homepage featured-festival follow-up: migration 017 keeps one published festival featured at a time. Existing duplicate selections resolve to the newest published item, matching the homepage query order; selecting a different published festival clears the previous flag atomically. Draft and archived festivals cannot remain featured. A disposable PGlite check covered migration cleanup, switching, archiving, draft handling, and inserting a newly featured festival. No hosted migration or deployment was run here.

Registration-number card lookup (2026-12-23): the public Find my registration page now takes an exact registration number and opens one read-only card without an email code or participant session. The new `202612230002_public_registration_card_lookup.sql` migration adds a service-role-only lookup function and hashed-attempt rate log; apply it to staging after preceding registration migrations, then test with synthetic records. Card output contains festival, event, names, institution, class/category, number, and status but no contact data. The separate email-code confirmation flow remains required to accept participation. Existing email-authorized UUID links remain guarded for their short lifetime. Production migration, real database lookup, and browser print checks have not been performed.

Contact-based read-only card lookup (2026-12-24): registration number remains exact-card lookup; registered email and normalized phone can now list matching card summaries, ten per page. `202612240001_registration_contact_card_lookup.sql` adds a service-role-only search function using the existing hashed attempt log, tighter rate limits, bounded pagination, and contact indexes. Public payloads omit email, phone, and private fields. The SQL fixture in `supabase/tests/registration_contact_card_lookup.sql` covers individual/team/multiple/invalid/no-match/read-only behavior when run in staging. The migration and SQL fixture have not been applied or run against production. Contact knowledge is not ownership proof; rate limits mitigate but cannot eliminate enumeration risk.

## Admin-only TEST participation — 2026-12-27

Implemented dedicated editorial create/delete actions, explicit database TEST
markers, creator/remover auditing, test filtering, private card previews and
opt-in TEST check-in printing. Public lookup and operational duplicate claims
exclude tests; result links and member IDs reject them. Ordinary public dummy
contacts still require verification. No production migration or data changes.

Setup, migration ordering, cleanup behavior and verification limits:
[Admin test participation](ADMIN_TEST_PARTICIPATION.md).

### TEST visibility and duplication follow-up — 2026-12-27

Fixed the admin default Records filter hiding newly created TEST entries and
reporting a misleading filtered zero count. Tests now appear by default; prints
remain opt-in. Successful creation verifies the saved row and links directly
to the festival's TEST list. Added editorial-only, audited, atomic duplication
of 20/50/100/custom additional TEST rosters with retry protection and complete
team copying. Apply new migration `202612270003_duplicate_admin_test_participation.sql`
after 002. Verification details: [Admin test participation](ADMIN_TEST_PARTICIPATION.md).

### Participant bulk cleanup / sticky-header correction — 2026-12-27

Registered the missing semantic surface colors and added opaque, layered sticky
participant table headings. Added multi-select deletion with explicit team
expansion/count confirmation and protected atomic database cleanup. Editors can
remove tests; real deletion stays superadmin-only. New migration:
`202612270004_bulk_participant_deletion.sql`, after 003. Synthetic SQL tests and
Chromium desktop/mobile light/dark fixtures passed. Setup and verification:
[Admin test participation](ADMIN_TEST_PARTICIPATION.md).

### Fill first-page A4 capacity — 2026-12-27

Removed the first-page 12-row maximum. Both the first and continuation pages
now pack complete rows using their measured heights and their own available
A4 space. The first page still reserves its heading, summary, desk notes and
signature/footer area; short lists retain up to 12 total rows for handwriting
when the measured space permits. Wrapped entries take priority over blank rows.
The 12-row rule is a short-list minimum, no longer a page capacity limit.
Transient zero-height measurements (such as when printing hides the measuring
container) no longer overwrite pagination. Print color-scheme is forced to
light so even A4 page margins remain white from a dark-mode browser.

Verified saved A4 PDFs with 1, 12, 13, 20, 50 and 72 normal entries, plus 1, 5,
13, 50 and 72 entries with wrapped long names/team details. The synthetic
72-entry normal list packed as 16 / 26 / 26 / 4; this is a measured result,
not a hardcoded count. PDFs matched the rendered page count with no extra
pages, skipped/duplicated registration numbers or broken serial numbering.
The first page alone retains full branding and the summary; continuation
headers and page numbers remain intact. One entry still produces one filled
row plus eleven blank rows. The first-page PDF was visually inspected and its
white margin confirmed in dark mode. Regression tests cover capacity beyond
12, variable heights, exact-fit boundaries and empty/short lists.
No migration or production data changes are required.
