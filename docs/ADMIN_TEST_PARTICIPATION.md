# Admin test participation

Open **Admin → Participants → Create test registration** at
`/admin/participants/test-registration`.

Choose a saved festival and segment. The segment's configured Individual/Team
mode, team size, class/category, Project Display, institution and mixed-class
rules apply. Test registrations can be created for unpublished or closed
festivals so draft programmes can be checked. Segments still need valid saved
registration settings. Leader contacts start as `admin@gmail.com` and
`01999999999`; phone numbers use the existing international normalization.

The create action and database RPC both require an active editor,
executive_admin or super_admin identity. The retained legacy contributor role,
inactive profiles, missing identities and anonymous callers are rejected.
Executive admins inherit the project's editorial RLS tier. The request UUID
makes an unchanged retry return the same registration, while changed retries
are rejected. Do not refresh the page during an uncertain save; retry the same
form first.

## Setup

Apply `supabase/migrations/202612270002_admin_test_participation.sql` **after all
previous migrations**, including both `202612270001_...` files. Apply it to a
local/staging database first. This work did not apply it to production.
No new environment variables, SMTP settings or email templates are needed.
Deploy the application and migration together before using these controls.

This additive migration preserves existing records as `is_test = false` and
adds `is_test` / `test_created_by` columns, editorial RPCs, test-aware duplicate
claims, and public/result exclusions. It preserves RLS. It consumes the existing
registration-number sequence only inside the owner-executed insert trigger;
no new sequence/client write grants are needed. The owner-only
`real_festival_registrations` view is used by existing trusted readers and
claim-check wrappers. Result searches keep their original invoker permissions
and base-table RLS. A separate trigger rejects test IDs in both registration
links and result member IDs, including drafts and publication updates.

## Viewing, printing and cleanup

The Participants **Records** filter defaults to **Include TEST registrations**.
Choose **TEST registrations only** or **Real registrations** to narrow the list.
Real participation totals remain separate from the TEST entry count.
A TEST card preview uses the same card component as public cards, but requires
an editorial admin session at every request and has a prominent TEST banner.
It exposes no email or phone. Public lookup cannot open it by number or UUID.

Print previews exclude TEST entries unless **Include TEST records in print
previews** is explicitly checked. Included rows carry an ink-friendly TEST label.
The existing measured A4 layout and print controls are reused. There is no new
export endpoint. Future operational exports/reports must filter `is_test = false`.

**Delete** on a TEST row confirms removal of that whole test team. Any allowed
editorial admin can remove tests; real deletion remains super-admin-only.
Cleanup removes linked pending attempts and cascade-dependent confirmation
challenges. It refuses mixed real/test teams or unexpected result references
instead of deleting valuable linked data. Creation and cleanup write audit log
entries with actor IDs, creator IDs and affected registration IDs/numbers.
Shared contact values do not identify a test. Public submission never gains a
bypass from either dummy contact and still requires its normal verification.

## Verification performed

All existing migrations plus the new migration applied to a disposable PGlite
PostgreSQL database. Supabase Auth/Storage schema interfaces were stubbed;
actual project tables, functions, grants, RLS and registration triggers were
loaded from repository migrations. `supabase/tests/admin_test_participation.sql`
then passed with rolled-back synthetic fixtures. It covers:

- Editor, executive admin and superadmin creation and deletion.
- Missing identity, legacy contributor and anonymous RPC rejection.
- Retry idempotency, class rejection, duplicate team member rejection and
  whole-team cleanup with real records preserved.
- Phone normalization, immediate TEST readiness, creator/remover audit entries.
- Exclusion from exact-number, email and phone public lookup and result search.
- Rejection of test result links and forged result member IDs.
- Public dummy-contact submissions remaining pending; real duplicate claim
  checks ignoring test contacts; no test confirmation challenges.

Focused TypeScript tests cover roster validation, category boundaries,
University/Open to All, Project Display, team size/institution requirements,
shared guardian contact validation and default print exclusion.

This verifies database behavior in isolation. It does **not** claim live
production role testing, SMTP delivery, authenticated browser interaction,
mobile screenshots or visual PDF inspection. No real emails, production
registrations or production settings were changed. Those browser workflows
should be smoke-tested on a deliberately accessible staging deployment after
applying the migration. The same role-guarded code runs on localhost and Vercel;
there is no hostname-based bypass.

## Visibility and bulk copies — 2026-12-27

The admin directory now **includes TEST entries by default**. Operational print
previews still exclude them until explicitly enabled. Previously the directory
started at **Real registrations** and counted only the filtered rows, so an
existing TEST registration could appear to be missing with “0 TEST entries.”
A hidden-tests notice and a separate saved-test total now explain that state.
The creation action verifies persistence through the authenticated participant
reader before reporting success. Its success link opens
`/admin/participants?records=test&festival=...` directly.

Every TEST row has **Duplicate TEST…**, offering 20, 50, 100 or a custom 1–100
**additional** registrations. A team copy includes its entire roster, even when
the action is opened from a teammate's row. Names/team labels receive TEST copy
suffixes for identification; original rows are unchanged. Each copy has new
registration IDs and numbers and remains private TEST data. No emails are sent.
The maximum batch size is 1,000 participant rows.

Apply the additional migration
`supabase/migrations/202612270003_duplicate_admin_test_participation.sql` after
`202612270002_admin_test_participation.sql`. Existing installations that already
applied 002 need **only 003** for the database update; do not rerun the old
migration. Deploy the corresponding application changes normally.

The server action and RPC both require the editorial roles. The RPC rejects
real source records, uses the existing test creator for eligibility validation,
and commits a batch atomically. A request ID and audited batch receipt prevent
retries or double-clicks from creating another set. Reusing that request with a
different count, source or actor is rejected. Create/delete audit records remain
in place and a batch audit records the actor, source and copy IDs.

Additional isolated SQL regression tests in
`supabase/tests/admin_test_duplication.sql` cover all three permitted roles,
20-copy individual batches, 20 complete team copies, repeated batches, changed
retry counts, invalid counts, unauthorized requests, real-record rejection,
failed-batch rollback and original-record preservation. Unit tests separately
check list visibility and print exclusion. No production test records were
created during verification.

## Bulk cleanup and opaque table headers — 2026-12-27

Select participant checkboxes (or **Select all filtered participants**), then
choose **Delete selected**. Deletion uses the selected rows in the current
filtered view. Hidden selections are reported and are not silently included.
Linked TEST teammates are the explicit exception: choosing any test-team member
expands cleanup to that entire test team. The toolbar and confirmation report
the extra teammates and actual affected count. Printing remains independent of
deletion selection and continues to exclude TEST rows unless enabled.

Editors/executive admins can bulk-delete TEST records only. A mixed selection
containing real entries disables their button and is also rejected server-side.
Superadmins may delete selected real registrations; unselected real teammates
are preserved, with the existing leader-promotion behavior. Existing published
result snapshots survive through the existing nullable registration link.

Apply **only** `supabase/migrations/202612270004_bulk_participant_deletion.sql`
after the previous migrations. The new authenticated RPC checks the saved role,
locks the affected rows, compares the confirmed ID set with the current roster,
and delegates cleanup to the existing audited functions in one transaction.
Any stale selection, permission failure or deletion failure rolls back the
whole batch. Maximum 500 selected registrations / 1,000 affected entries.
Per-record audit events and a bulk event identify the actor and removed IDs.
No new direct table/sequence write permissions are granted.

The table's old `bg-surface-raised` utility referenced an unregistered Tailwind
color, leaving its sticky header transparent. The shared semantic surface
colors are now registered. The participant table also uses an explicitly opaque
header/cell background, z-index and an isolated scrollport. Header backgrounds
resolve to the proper solid light/dark surfaces; rows no longer show through.

Verification: all migrations and the three participation/deletion SQL suites
passed in disposable PostgreSQL with synthetic fixtures. Additional tests cover
team expansion, hidden selections, count limits, confirmation, permissions,
stale selections, rollback after a later deletion failure, real-team promotion,
result-snapshot preservation and audit counts. Chromium fixtures rendering the
actual Directory component passed at 1440px/390px in light and dark modes.
Before/after header backgrounds, scrolling and page-width bounds were checked;
selection, cancellation, loading guards, 20-row deletion and editor restrictions
were exercised with mocked server actions. Database authorization and writes
were tested separately using the actual migration functions. No live production
rows were deleted, and no production browser end-to-end run is claimed.
