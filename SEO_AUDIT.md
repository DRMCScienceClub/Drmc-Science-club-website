# DRMC Science Club SEO audit

Audit date: 26 December 2026. Working branch: `seo-audit-2026-12-26`.

## Existing implementation retained

- `src/lib/site-origin.ts` already defines `https://drmcsc.org` as the official origin, while allowing explicit localhost and preview origins. `NEXT_PUBLIC_SITE_URL=https://drmcsc.org` remains the required Vercel Production setting.
- Root metadata already had `metadataBase`, a title template, description, organization identity, and Open Graph/Twitter basics. Every public archive and detail page already had route-specific titles and canonical paths, except segment results.
- `src/app/sitemap.ts` already queries published CMS content and excludes administration, authentication, registration, and lookup routes. Festival test slugs are excluded. `src/app/robots.ts` points to the configured sitemap and discourages crawling private routes; authorization remains server-side.
- The favicon and manifest use existing club artwork. The homepage keeps its existing title and canonical. No Search Console verification files or tags were changed.

## Changes in this branch

- Added safely serialized Organization and WebSite JSON-LD to the root layout, using the existing club logo and college name. No address or social profile is asserted from unverified fallback data.
- Added BreadcrumbList JSON-LD to published festival, activity, achievement, magazine, and mentor detail pages.
- Added Event JSON-LD to indexable festival pages only when both configured dates are valid calendar dates in chronological order. The event uses saved title, description, venue, cover and date values; no times are invented.
- Added unique title, description, canonical, Open Graph URL, and noindex behavior to segment Results pages. Results with no published entries and test festivals remain noindex.
- Added published segment Results URLs to the sitemap. No draft results are included.
- Removed sitemap `lastModified` values derived from activity and festival event dates. Event dates are not evidence that those pages were modified. Achievement `updatedAt` remains when valid.
- Added route-specific Twitter image metadata for activities and achievements. The root Open Graph/Twitter image uses the existing club logo.
- Added focused tests for origin-based breadcrumbs and calendar date validation.
- Removed the shared public-route loading skeleton. Google Search Console's live renderer captured that fallback after one Next.js chunk failed to load. The homepage now waits for its server-rendered content instead of requiring client JavaScript to replace a full-page skeleton. Activity and achievement routes retain their own loading states.

## Route and content audit

| Route group | Indexing and metadata |
| --- | --- |
| Home, About, Activities, Achievements, Festivals, Magazines, Executives, Contact, Join | Existing unique metadata and canonical URLs retained. |
| Published activity, achievement, festival, magazine, mentor detail | Existing CMS-driven metadata and canonical URLs retained; structured breadcrumbs added. |
| Published segment results | New unique metadata and sitemap entry; unpublished result pages are noindex. |
| Admin, Auth, registration forms, private cards and lookup | Existing layout-level noindex retained; excluded from sitemap. |

Existing semantic page headings, visible breadcrumb links, internal navigation, and descriptive content image alt fields were reviewed. This change does not alter visual layout. Image delivery continues through `next/image`. Broad performance scores and search ranking require post-deployment measurement rather than inference from a local build.

## Verification

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `node --import tsx --test tests/seo.test.ts tests/site-origin.test.ts`: passed.
- `npm run build`: initial sandbox run failed while fetching published activities because DNS returned `EAI_AGAIN`. The build passed with network access.
- Full test suite: 24 files passed and 5 existing, unrelated test files failed (`contact-role-phones`, `database-permissions`, `festival-results`, `notification-bar`, and `segment-registration-state`). These files and their corresponding features were not changed in this branch.
- Generated sitemap: 61 official-domain URLs; no old Vercel, admin, authentication, or registration-form URLs. No segment Results URL was emitted because the current public dataset has no published result pages.
- Generated robots.txt points to `https://drmcsc.org/sitemap.xml`.
- Rendered production-mode homepage returned HTTP 200 with canonical `https://drmcsc.org`, the existing club logo as Open Graph image, and Organization/WebSite JSON-LD. A published festival returned HTTP 200 with its own canonical and Organization, WebSite, BreadcrumbList, and Event JSON-LD.
- After removing the shared public loading boundary, the local production server returned HTTP 200 to both browser and Googlebot user agents. Both responses contained the real homepage heading and neither contained the `Loading page` fallback. The reported production JavaScript chunk also returned HTTP 200 when checked; its earlier Google rendering failure was not reproducible and may have been transient.

## Manual checks after deployment

1. Confirm Vercel Production has `NEXT_PUBLIC_SITE_URL=https://drmcsc.org`, then redeploy this branch only after review and merge.
2. Inspect `https://drmcsc.org/`, `/robots.txt`, and `/sitemap.xml`; confirm the homepage canonical, structured data, robots sitemap URL, and published CMS paths use `drmcsc.org`.
3. Run Google Rich Results Test or Schema Markup Validator on a real published festival. Google may choose not to show enhanced results even when markup is valid.
4. Continue monitoring Search Console indexing and mobile Core Web Vitals. Search result sitelinks and favicon display are controlled by Google and can lag deployment.

No database migration, production record change, email delivery, merge, or deployment is part of this audit.
