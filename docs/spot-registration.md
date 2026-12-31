# Volunteer spot registration and Campus Ambassador pickup

## Rollout

1. Install from the lockfile with `npm ci`. The mobile scanner uses `html5-qrcode`. This update adds no new environment variables. Keep the existing Supabase, server-side service key, lookup secret and online email configuration.
2. Back up the database and rehearse in staging. Apply [202612300008](../supabase/migrations/202612300008_spot_registration_desk.sql) only if it is missing, then [202612300009](../supabase/migrations/202612300009_volunteer_spot_registration.sql) as the migration owner. Coordinate the application release with the database change during a quiet period. The new migration retires the earlier public spot submission and card functions. Older versions of the desk cannot create registrations afterward.
   If the form says the function is unavailable, check that `public.register_spot_roster` from migration 009 exists and is executable by `service_role` in the same Supabase project configured in Vercel Production. Also check PostgREST's schema cache. Do not retry with a fresh request until the database is ready; a failed call to a missing function creates no registration.
3. Review **Legacy pending** entries separately against actual payment records before opening the desk. The migration preserves their IDs, payment state and history. It never promotes them, and matching emails cannot be registered at the desk for the same event until reconciled. There is no automatic payment reconciliation or approval screen.
4. Release the matching application. Use HTTPS and allow camera access on volunteer phones. Only active editors, executive admins and super admins may register participants.
5. In **Festivals**, edit a published upcoming or ongoing festival. Enable spot registration on each desired segment. Enter the fee in whole BDT per entry, including one fee per team. Use 0 for free. The descriptive fee field can contain prose, so the desk uses a separate numeric value. Published Olympiads with enabled choices are free. Check the offered categories and team limits. When online registration is closed or unconfigured, choose the desk mode separately. Save.
6. Replace all previous segment QR sheets. In **Participants → Spot Registration**, choose the print festival and press **Print All Segment QR Codes**. Use A4 portrait with browser headers and footers off. Reprint when titles, slugs or fees change. Codes identify admin paths on `https://www.drmcsc.org`. The scanner opens the matching path on the current site, including on staging. Scanning grants no permission.

## Staff workflow

1. Open **Participants → Scan Segment QR** on a phone. Alternatively, use **Spot Registration** to choose the festival and segment manually. Check the segment and fee.
2. Hand over the form under supervision. The form omits the dashboard and directory. The device remains signed in, so keep it in sight and take it back before submission.
3. Collect the fee in person and acknowledge receipt for paid entries. Free entries have no payment control. Press **Register participant** once. The site records the acknowledgment, without processing a payment.
4. On success, let participants note their IDs. Each team member has their own ID. Use **Register Another Participant** to clear the form for the same event or **Scan Another Segment** to change events. If the connection fails, retry unchanged and check the directory before collecting another fee.
5. Use the main participant directory to search individual IDs, mark attendance and prepare lists. The desk counts each team once. Spot entries are confirmed in the registration transaction without an OTP, participant QR or required card. Online email verification, secure lookup and printable ID cards continue separately.
6. Use **Campus Ambassadors → Verify CA QR Code** for pickup only. Check the photo, name and institution before confirming. The CA scanner accepts CA codes and has manual CA ID lookup. Previously issued CA links still open the CA page. Participant and segment codes cannot verify a CA.

## Local checks

Run `npm run lint`, `npm run typecheck`, `npm run build` and `node --import tsx --test tests/spot-registration.test.ts tests/registration-qr.test.ts tests/registration-confirmation-contract.test.mjs tests/public-registration-card-contract.test.mjs tests/participants.test.ts tests/festival-results.test.ts`. Run [tests/spot-desk.sql](../tests/spot-desk.sql) only on a disposable database with the migrations applied. The script rolls back its fixtures. Before using the desk at the festival, test the printed codes with a real phone and the staging admin scanner.
