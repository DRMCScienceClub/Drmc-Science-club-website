# DRMC Science Club Website

The official website for *Dhaka Residential Model College Science Club (DRMCSC)*. The approved Phase 1 public experience combines the club's supplied artwork and official records with a responsive information architecture and reusable design system. Phase 2 adds the Supabase CMS foundation, protected administration workflow, content import tooling, and operational documentation without replacing that public design.

Public visitors never need an account. Administrator access is invitation-only; there is no public registration flow.

## Technology

- Next.js 16 with the App Router
- React 19 and TypeScript in strict mode
- Tailwind CSS 4
- Supabase Auth, PostgreSQL, Storage, and Row Level Security
- `@supabase/ssr` and `@supabase/supabase-js`
- ESLint with the Next.js configuration
- `next/image` for stable, responsive visual assets and a system-font stack for offline-safe builds
- Centralized, typed content records

## Phase 1 public baseline

The public baseline provides the full route architecture, centralized typed content, supplied archival media, responsive and accessible layouts, and honest missing-data states. Phase 2 migrates these view-facing contracts gradually rather than redesigning working pages.

- Complete responsive public route set for the home page, club information, activities, achievements, festivals, Aurora magazine archive, executive panels, contact, and membership guidance.
- Account-free public access and a private administrator surface.
- A teal-led institutional visual system with dark navy feature areas, restrained science-blue and gold accents, subtle scientific grids, clearer card borders, and softly graduated light surfaces.
- Reusable, provenance-aware festival, magazine, activity, achievement, and executive components backed by centralized TypeScript records.
- High-resolution supplied DRMC Science Club branding across the shared header/footer logo, home hero, browser favicon, Apple touch icon, and installable application icons.
- Progressive route, hero, menu, reveal, and parallax motion with keyboard, reduced-motion, and hydration-safety protections.
- Poster-backed festival history for the 8th–17th editions, six supplied activity programmes, 14 achievement announcements, a 15-volume Aurora archive model, and notice-verified 2024–25 and 2025–26 executive panels.

## Phase 2 CMS foundation

Phase 2 introduces a versioned Supabase schema for administrator profiles,
festivals, activities, achievements, magazines, executive panels,
notifications, media, private contact/join submissions, settings, and audit
records. Every exposed table has Row Level Security. Anonymous database clients
may read only published content; private submissions and administrator data are
restricted to authorised roles.

Public Contact and Join forms submit through server actions into dedicated
private tables. A honeypot, Zod and database validation, removal of direct
anonymous table inserts, and a pseudonymous database rate limit provide basic
abuse protection. Authorised editors and super administrators review the
records from `/admin/submissions`.

Editors and super administrators can update the public location, email,
telephone, office hours, map URL, and official social profiles from
`/admin/settings/contact`. Public pages read only the narrowly exposed
`public_contact` setting and retain reviewed fallback values during setup.

Super administrators can invite additional administrators from `/admin/users`.
The invitation is sent by Supabase Auth through its configured SMTP and opens the
public website's `/auth/confirm` route. New invitees set a password before
their selected role activates; existing Supabase Auth users accept the link
without changing their password. Pending, accepted, expired, and revoked
invitations are listed on the same page. Administrators sign in at
`/admin/login`, where password visibility and a reset link are available.
Website administrators do not need Vercel or Supabase dashboard accounts.
Apply migration `202612120024_admin_invitations.sql` and follow the Auth URL,
SMTP, and deployment-protection checklist in `SUPABASE_SETUP.md` before use.
Paste the three branded Supabase Auth templates from
`docs/ADMIN_AUTH_EMAIL_TEMPLATES.md` into the matching dashboard template
sections. Participant registration confirmation emails use the website's
separate Resend API settings.

Admin pages, actions, and the media API check the current Supabase Auth user
and active profile on the server. The dashboard has **Log out** controls on
desktop and mobile; logging out revokes the current session's refresh token and
clears its browser cookies. Navigating to a public page keeps an active admin
session until the administrator logs out. Protected responses use private
no-store headers, and the dashboard rechecks its session on restore, focus,
visibility changes, and periodically. Supabase access JWTs remain valid until
their configured expiry even after refresh-token revocation; the app cannot
promise immediate rejection of a copied, unexpired access token. Keep the JWT
lifetime appropriately short in Supabase Auth settings. Participant email-code
lookup uses a separate cookie and is unaffected by admin logout.

The migration also creates private `cms-staging` and public `cms-public`
Storage buckets. Admin editors upload images and PDFs directly in festival,
activity, achievement, magazine, and executive forms; mentor portraits have
their own upload control. The file picker and drop area use the existing
server-side signature and size checks. Files stay in private staging while a
record is a draft and receive a new public object path when an editor publishes
the record. Existing published media can still be chosen within the form.
Removing or replacing a reference does not delete a shared file. The protected
`/admin/media` page and upload endpoint remain available for maintenance, but
the page is no longer in the main admin navigation. Uploads abandoned before
saving can leave unreferenced draft assets in staging; review those assets
periodically before deleting them, and never remove a published object without
checking all content references. No new bucket or migration is required.

Operational entry points:

```bash
# Inspect the deterministic import without writing
npx tsx scripts/seed-supabase.ts

# Apply to local Supabase after configuring .env.local
node --env-file=.env.local --import tsx scripts/seed-supabase.ts --apply

# One-time only, with ALLOW_INITIAL_ADMIN_BOOTSTRAP=true
node --env-file=.env.local --import tsx scripts/bootstrap-admin.ts
```

Read [SUPABASE_SETUP.md](SUPABASE_SETUP.md) before applying a migration or
creating an administrator. Future executive teams should also follow
[the CMS handover checklist](docs/CMS_HANDOVER.md).

## Run locally

### Prerequisites

- Node.js 20.9 or newer
- npm (the repository includes `package-lock.json`)

### Setup

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Static fallback content can still render without Supabase values. Database-backed and administrator features require the project URL and anonymous key; trusted maintenance scripts additionally require the server-only service-role key. Never commit real keys or credentials.

### Quality checks

```bash
npm run lint -- --max-warnings=0
npx next typegen
npx tsc --noEmit --incremental false
npm run build
git diff --check
npm start
```

Run lint, route type generation, the standalone strict TypeScript check, the production build, and `git diff --check` before opening a pull request. Also run `npx supabase db lint` and migration/RLS tests whenever database files change. `npm start` serves the production build after `npm run build` succeeds.

## Public routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page with announcement, festival, activity, magazine, executive, achievement, social, and membership previews |
| `/about` | Club story, mission, values, and institutional context |
| `/activities` | Activity archive |
| `/activities/[slug]` | Individual activity details |
| `/achievements` | Poster-backed student and team distinctions in supplied publication order |
| `/festivals` | Latest verified science carnival and chronological festival archive |
| `/festivals/[slug]` | Festival overview, segments, schedule, results, partners, gallery, and documents |
| `/magazines` | Annual magazine archive |
| `/magazines/[year]` | Magazine cover, description, highlights, and publication details |
| `/executives` | Current and archived panels with per-session batch photography, role groups, moderator, advisers, and institutional leadership |
| `/contact` | Club contact information, location, and direct enquiry channels |
| `/join` | Public membership information and future intake pathway |
| `/admin/login` | Invitation-only administrator sign-in |
| `/admin` | Protected, role-aware content dashboard |

Unknown activity, festival, and magazine identifiers resolve to the site-wide 404 experience. Route-level loading and empty-state patterns keep asynchronous and content-free states intentional.

## Project structure

```text
src/
├── app/
│   ├── (public)/          # Public pages and dynamic detail routes
│   │   └── template.tsx   # Public route-transition boundary
│   ├── admin/             # Protected login, dashboard, and CMS routes
│   ├── globals.css        # Design tokens, base styles, and motion preferences
│   ├── layout.tsx         # Root metadata and document shell
│   └── not-found.tsx      # Site-wide 404 state
├── components/
│   ├── brand/             # Replaceable club mark and brand treatments
│   ├── features/          # Domain sections and cards
│   ├── layout/            # Header, navigation, announcement bar, and footer
│   └── ui/                # Reusable interface primitives
├── data/                  # Single source of truth for typed public content
└── types/                 # Shared domain and component types
public/                    # Supplied archive artwork and supporting visual assets
scripts/                   # Controlled content import and first-admin bootstrap
supabase/migrations/       # Versioned PostgreSQL, RLS, audit, and Storage setup
docs/                      # Operational handover material
```

Page files compose shared components and read through `src/lib/content`. That
repository queries published Supabase records when configured and uses
`src/data` only as an environment-safe local fallback; page files should not
carry duplicated festival, magazine, activity, achievement, or executive data.

## Visual system and motion

The light interface is built around a pale teal page canvas rather than flat white. Teal-tinted paper and slate tokens carry that treatment through headers, grid sections, cards, and calls to action, while dark navy sections provide institutional contrast. Gold remains a small editorial accent. Shared `surface-card` and `surface-border` treatments keep white and near-white information panels distinct from scientific-grid backgrounds without making every divider heavy.

Public routes are wrapped by a shared transition boundary and progressive motion controller. Hero entrances, scroll reveals, subtle parallax, and the responsive menu use CSS animation or the Web Animations API without changing React-owned server markup before hydration. Content therefore remains visible without JavaScript, keyboard focus settles animated content immediately, detached animations are cleaned up, and `prefers-reduced-motion` removes non-essential movement.

## Theme system

The website supports Light, Dark, and System colour modes. The switcher appears in public navigation and the administrator workspace. A document-head script applies the saved preference before the page paints, while System follows the visitor’s operating-system preference and updates when it changes.

Theme values live in `src/app/globals.css`. Adjust the `--theme-*` variables and the `html.theme-dark` rules there to refine shared page surfaces, borders, text, and focus colours. The existing Tailwind palette remains the source for DRMC identity accents; dark-mode overrides preserve the established content and CMS UI without changing data or Supabase logic.

## Supplied and verified content assets

The shared `LogoMark` uses the newly supplied 4320-pixel transparent DRMC Science Club artwork, normalized without resizing or altering its visible pixels at `public/images/brand/drmc-science-club-logo.png`. It is statically imported so Next.js gives each revision a content-hashed URL, then delivered at the explicitly enabled 100-quality setting to avoid stale or visibly compressed brand artwork. The multi-size browser favicon and `/icon.png` are generated directly from that transparent source and retain a transparent canvas. The corresponding original high-resolution light-background source is retained byte-for-byte at `public/images/brand/drmc-science-club-logo.jpeg` and supplies the Apple touch icon and 192/512-pixel installable-app icons. The home hero uses a responsive editorial split—message and actions first on the left, prominent club mark on the right at desktop widths, and text before artwork on smaller screens. The real logo remains isolated behind reusable brand components so a later approved variant can be adopted without changing page layouts.

Ten supplied carnival posters are normalized under `public/images/festivals/archive/` and power poster-backed records for the 8th through 17th editions (2015–2026, with no invented entries for years absent from the supplied set). Festival records carry a provenance state. Poster-backed entries publish only details visible in the supplied artwork—edition, title, dates, theme, listed segments, and displayed sponsor or partner roles—while unavailable schedules, results, rules, venue records, and resources use explicit empty states. The 17th carnival is the latest verified edition and is archived as completed on 21–23 January 2026.

The supplied 2024–25 and 2025–26 executive-panel photographs are stored under `public/images/executives/` and rendered uncropped at the top of each selected batch. Names, official designations, moderators, and institutional leadership are transcribed from the supplied committee-formation notices. The notice-verified 2025–26 roster contains 13 student officers and is the current directory record; the 2024–25 archive contains 15 student officers.

The committee notices themselves are intentionally not copied into the public site because they contain student or staff administrative details, phone numbers, college numbers, and signatures. Those private fields and shifts are not published, the Chief Club Co-Ordinator and Principal are not relabelled as advisers, and no left-to-right identity mapping or individual portrait crop is inferred from the group photographs. Individual member cards retain clearly described portrait placeholders until approved portraits and identity mappings are supplied.

Six activity records use the supplied programme posters for events from August 2025 through August 2026. They are ordered from verified ISO dates rather than their declaration order. The achievement archive contains 14 supplied congratulations posters. Because most achievement artwork prints only a year, records are ordered newest-first by the supplied publication sequence; a year appears only when it is printed on the artwork, and undated sources are labelled accordingly.

Aurora is recorded as a 15-volume publication. Phase 1 includes detailed prototype records for Volumes 13–15; Volumes 1–12 are clearly marked as awaiting archival verification instead of assigning invented covers, dates, or files.

## Prototype boundaries

- Festival registration, contact, membership, download, and online-reading actions are demonstrations unless explicitly linked to a public resource.
- The migration and application support Supabase, but every local, staging, and production environment still requires its own project, secrets, migration run, Auth configuration, and authorization tests.
- There is intentionally no public member-login or registration flow. Administrator accounts are provisioned manually and remain inactive until an authorised role is assigned.
- Facts in the festival, activity, achievement, and executive archives are limited to the supplied posters and committee notices. Existing magazine prototypes and other unverified fields remain explicitly labelled or use missing-data states.
- Confirm publication consent for both supplied executive group photographs and the achievement artwork before production launch; individual student portraits remain placeholders until approved images are provided.
- The supplied club mark is isolated behind a reusable logo component. Confirm ownership, official status, clear-space guidance, and permitted variants before production use.

## Accessibility and responsive behavior

The interface is mobile-first and uses semantic landmarks, logical heading order, descriptive labels, visible keyboard focus, accessible color contrast, touch-friendly controls, and stronger boundaries between pale cards and backgrounds. A progressive-enhancement motion controller adds staggered hero entrances, scroll reveals, subtle parallax, mobile-menu motion, and route transitions while leaving content visible without JavaScript and avoiding server/client hydration mismatches. Decorative artwork is separated from meaningful content, and motion is removed when the visitor enables `prefers-reduced-motion`.

When extending the prototype, preserve keyboard access, useful alternative text, non-color status cues, and the current focus treatment. New forms must include associated labels, actionable error messages, and a clear submitted state.

## SEO and content quality

The root layout provides shared metadata while each route supplies a meaningful title and description. Dynamic detail routes derive metadata from their matching content record and return a true not-found state for unknown identifiers. Phase 1 also includes generated `robots.txt`, `sitemap.xml`, a club-logo favicon, Apple touch icon, and manifest-ready application icons. Add approved Open Graph imagery and organization/event structured data, and confirm whether bilingual content is required.

`https://www.drmcsc.org` is the official production origin. The app uses this origin on Vercel Production. Keep the Vercel Production setting `NEXT_PUBLIC_SITE_URL=https://www.drmcsc.org` aligned with that origin. The shared origin supplies sitemap URLs, robots, canonical/Open Graph metadata, administrator Auth redirects, and participant confirmation links. The code defaults to the official domain when the variable is absent. Set `.env.local` to `http://localhost:3000`; a deliberately accessible Preview deployment may use its own exact HTTPS origin. Do not use an incoming Host header to construct email links.

In Vercel Project Settings → Domains, connect both `drmcsc.org` and `www.drmcsc.org` to Production with no domain-level redirects. Remove any old www-to-apex or apex-to-www rule once the application redirect is deployed. Next.js redirects apex and the former `drmc-science-club-website.vercel.app` alias to www, preserving paths and queries when requests reach Next.js. A domain returning a Vercel edge 404 must first be assigned to this project before an application redirect can run. Supabase Auth Site URL should be `https://www.drmcsc.org`; keep both www and apex `/auth/confirm` and `/auth/reset-password` callback URLs allowed during migration so previously emailed links work. The email templates in `docs/ADMIN_AUTH_EMAIL_TEMPLATES.md` must remain configured in Supabase; editing this repository does not publish dashboard templates. Participant confirmation uses the website's Resend API configuration, while the app's `NEXT_PUBLIC_SITE_URL` determines its confirmation links.

The sitemap includes only published archive/detail content and published homepage mentors. A published festival with the reserved `test` slug (or a `test-`/`test_` prefix) is deliberately noindexed and omitted from the sitemap. Unpublish test records in the CMS when they are no longer needed; no production records were changed by this rule.

## Environment and secrets

Only variables prefixed with `NEXT_PUBLIC_` may be exposed to browser code. The
`SUPABASE_SERVICE_ROLE_KEY` powers trusted server-only operations, including
administrator invitations and controlled maintenance scripts, and must never be
imported by a client component. Keep local values in `.env.local` and production
values in the deployment provider's encrypted environment settings. Remove the
temporary `INITIAL_ADMIN_*` values after the first administrator is bootstrapped,
and keep `ALLOW_INITIAL_ADMIN_BOOTSTRAP` disabled thereafter.

See [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) for database operations and [PROJECT_PLAN.md](./PROJECT_PLAN.md) for the route architecture and staged production plan.

## Club membership applications

The Contact page and `/join` offer online applications and separate official offline instructions. Active editors, executive admins, and super admins review the private applications under **Membership Applications**. Editors manage website content; executive admins can also invite and manage editors or other executive admins. Only super admins can assign the super-admin role or permanently delete administrators, participants, and results. Apply migrations `202612220027` through `202612220030` in order before deploying this role change. Existing Contributors become Editors and existing Editors become Executive admins. Pending invitations are superseded and must be resent with the new role. Festival programme editing still synchronizes segment and schedule child rows; review that workflow before treating child-row deletion as exclusively super-admin-only.

Apply the new `202610070006_science_club_applications.sql` migration once before using online applications. See [membership setup and verification](./docs/membership-applications.md) for exact Supabase steps, permissions, routes, and the future blank-form download.

# Festival registration cards and confirmation

The public **Find my registration** page accepts an exact registration number, registered email address, or registered Bangladesh phone number. A number opens only its exact card; email and phone searches show matching card summaries, with ten results per page. No lookup code, account, or existing session is needed to view and print a card. Cards and search results never expose email addresses, phone numbers, or private notes. Lookup is read-only.

Before enabling this flow, apply `supabase/migrations/202612230002_public_registration_card_lookup.sql`, then `supabase/migrations/202612240001_registration_contact_card_lookup.sql`, after all earlier registration migrations. They add a private attempt log and service-role-only lookup functions. Apply them to staging first and run `supabase/tests/registration_contact_card_lookup.sql` there with synthetic individual and team registrations. The existing `REGISTRATION_LOOKUP_SECRET` (at least 32 characters) remains necessary to hash rate-limit keys and for short-lived confirmation card links. It must be server-only in `.env.local` and Vercel, never committed.

Participation confirmation remains separate: new registrations receive an email code and a link to `/festival-registration/confirm`. Entering that code verifies the participant's email and accepts that specific place. A card lookup never changes the registration. The confirmation code expires after 10 minutes; the participation deadline remains 24 hours from registration. Participant confirmation emails use the Resend API, separately from Supabase Auth SMTP. Configure the server-only `RESEND_API_KEY` and `REGISTRATION_FROM_EMAIL` variables; use `DRMC Science Club <contact@drmcsc.org>` as the sender. Supabase Dashboard SMTP settings do not supply these application variables. No change to administrator Auth SMTP is required.

Campus Ambassador details are saved pending email verification. After applying `supabase/migrations/202612300003_ca_email_verification.sql`, the application sends an email verification link through the same Resend API. The link expires after 24 hours; applicants can request another email using their CA reference and application email. A provider acceptance message does not guarantee inbox delivery. Email verification accepts the registration and unlocks the QR code; staff scan that QR later for festival ID card pickup. Apply `202612300003_ca_email_verification.sql` and then `202612300004_ca_contact_lookup.sql` before deploying code that reads these fields. The public Find My Registration page searches CA applications by application email or phone through a rate-limited lookup; it no longer asks for the CA reference.

Superadmins can delete CA applications from the private detail page after applying `supabase/migrations/202612300005_ca_delete.sql`. The database action records the removal in the audit log, deletes any linked CA award, and clears CA referral links while preserving participant registrations. The server then removes the private applicant photo; a failed photo cleanup is reported separately to the admin.

Apply `supabase/migrations/202612300006_short_ca_references.sql` before deploying shorter CA references. New applications receive an eight-digit reference such as `CA-12345678`; existing 12-character references remain valid and unchanged. The database retains its unique reference constraint, and the application retries rare number collisions.

Apply `supabase/migrations/202612300007_ca_auto_accept.sql` before deploying the automatic CA acceptance change. Email verification then accepts the CA registration in the same database update. Existing verified CA applications become accepted; their references, photos, results, and participant referrals stay intact. The admin review control and its database permission are removed. CA awards are still chosen and published separately in the CA admin page. Only superadmins can delete CA applications.

For local browser testing, a Next development server accessed through `localhost` or `127.0.0.1` accepts `000000` for a new individual submission whose email is `admin@gmail.com` and phone is `01999999999`. This local path issues a pending code without sending email; the normal database verification and duplicate rules still apply. A short-lived, HTTP-only local cookie binds the shortcut to that pending request. Production builds cannot issue or verify these local test codes, even when they use the same database. Start a new submission after enabling this code; older pending requests are not converted. **The confirmed registration is stored in the Supabase database configured in `.env.local`**, so use a test database or remove the test registration afterward if `.env.local` points to a shared project.

Older database lookup functions remain for compatibility with existing verification flows, but the public Find my registration page no longer invokes them. Already-issued email-authorized UUID card links remain protected by their existing 20-minute grant. New card lookups use the restricted functions. Email and phone are guessable, so the contact search has stricter shared IP and contact-key rate limits, page bounds, and generic errors. These controls reduce bulk enumeration but cannot prove ownership of a contact address or number; a successful search reveals limited card details.

## Achievement dates and ordering

Achievements are grouped by known year, newest first. Within a year, known
months and days sort newest first; records with less precise dates follow. The
optional **Display order** breaks ties (lower values first), then stable record
ID. Unknown-year historical records always appear last. Editors can enter a
year alone, year and month, or a full date. New published records require a
year; pre-existing historical records without one remain valid.

Apply `supabase/migrations/202612120025_achievement_date_precision.sql` after
`202612120024_admin_invitations.sql` in development and staging before using
the updated achievement editor. It adds nullable month, day, and display-order
columns and preserves explicit date values already stored in JSON. It does not
infer dates from posters, upload times, or creation times. Review and test the
migration before any production application.
