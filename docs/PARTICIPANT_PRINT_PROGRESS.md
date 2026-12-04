# Participant printing checkpoint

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
