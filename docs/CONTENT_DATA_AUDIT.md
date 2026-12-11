# Public content data audit

Scope: public pages, content/admin save paths, Supabase reads, fallback fixtures, cache invalidation, metadata and sitemap.

| Changing fact or stale copy | Locations | Intended meaning | Source / treatment |
| --- | --- | --- | --- |
| Festival latest title, date, edition, segments and links | Festival index hero; festival detail | The selected published/featured festival | Published festival row and its structured data; select one record for the whole module. Segment count derives from that record. |
| “17th”, “January 2026”, “44”, “two full days”, poster/official/verified claims | Festival index/detail copy and fixture descriptions | Historical event facts and provenance | Historical festival record only. Remove from generic page copy; retain source details only in the relevant historical record. |
| Festival archive totals and edition coverage range | `siteStats`, archive page | Number/range of currently published records | Count the published dataset; gaps must be disclosed instead of implying continuous coverage. |
| Activity and achievement totals | `siteStats`, archive pages | Published records | Count the public published collections, not local fixture counts when database content is active. |
| Achievement “Year shown” and “Date not printed” | Achievements index/cards | Number of records with a printed year; unknown date | Count rows with explicit `year`; display “Date unavailable.” Never infer from upload time. |
| Magazine total volumes / “Full Aurora record · 15 volumes” | `src/data/magazines.ts`, magazine index | Recorded archive volumes vs. readable digital issues | Readable count derives from published records with a usable online resource. Historical club total needs a separately confirmed optional setting; do not substitute it for online count. |
| Homepage festival edition and Aurora volume | Homepage hero | Selected current festival and magazine | Existing featured-record selectors; values come from those selected records. |
| Current executive panel and mentors | Homepage, About, Executives | Current editorially selected panel / published mentor entries | Existing `isCurrent` and mentor publication settings. |
| Contact information and social links | Contact page/footer | Current ways to reach the club | `public_contact` site setting, with reviewed static defaults only if the setting is absent. |
| Schedule dates and registration state | Festival detail and registration | Current configured event rules | Festival/segment structured fields and dates; inclusive Dhaka calendar calculations. |
| Metadata and sitemap modified dates | `src/app/sitemap.ts`, detail metadata | Public URLs and content recency | Slugs and dates from published records; static page recency should not use old fixed 2026 dates. |
| Founding year, brand labels, generic headings | Site config and shared UI | Stable identity and interface language | Keep static while the founding year remains confirmed. |

## Findings and implementation

- The original build failure first came from a TypeScript union in `src/app/sitemap.ts`: an array of `Promise.allSettled` results erased the distinct collection types. `npm run typecheck` exposed the errors while the Next build worker only reported exit code 1. After that fix, the sandboxed build failed while prerendering `/sitemap.xml`; its Supabase DNS request returned `EAI_AGAIN`. The same read-only request returned HTTP 200 outside the network sandbox, and the full build then passed. This is a local sandbox restriction, not evidence of a Supabase outage or memory exhaustion.
- Public collection readers use `content:*` cache tags and enforce the published status/time filters. Configured query failures now throw instead of returning fixtures or empty lists. Public contact settings and notifications do the same. The existing public error boundary gives a retry option. A successful empty response still yields the normal empty state.
- Collection reads now page through the public Data API in batches of 500, so on-page totals are based on the complete published collection rather than the API's default row cap. This does not query private/draft records.
- Read-only `Prefer: count=exact` requests on 11 December 2026 returned these database counts:

  | Collection | Total | Published | Draft | Archived |
  | --- | ---: | ---: | ---: | ---: |
  | Festivals | 11 | 11 | 0 | 0 |
  | Activities | 6 | 6 | 0 | 0 |
  | Achievements | 17 | 17 | 0 | 0 |
  | Magazines | 3 | 0 | 3 | 0 |
  | Executive panels | 5 | 3 | 2 | 0 |

  Total/draft counts came from a server-only service-role read with no record data printed; anonymous public queries correctly exposed only the published counts. These are CMS records, not lifetime historical edition/volume totals. The historical Aurora volume total remains unconfirmed and is not displayed as an online issue count.
- Contact page, footer, and social links read the same `public_contact` setting. The footer now also displays the configured phone number. Static contact defaults apply only when the setting is absent or the database is unconfigured. Festival and activity date labels come from their structured calendar dates for configured records; missing dates show “To be announced.”
- Featured festival selection uses the selected published record for the section copy, image, date, venue and links. If more than one published festival is featured, the newest year, then end date, then slug determines which appears. Historical festival records were not changed.
- Sitemap and metadata URLs use `NEXT_PUBLIC_SITE_URL` when set, falling back to the planned club domain; invalid/missing content dates are omitted from sitemap `lastModified` rather than serialized as invalid timestamps. Static-param generation no longer converts failed content reads into a silent empty route list.
- No production data, migration, deployment, commit, or push was performed.

## Remaining limits

- The public Data API correctly does not report draft totals to anonymous visitors. The database-wide counts above are diagnostic snapshots, not a live public metric.
- A build in the network-restricted sandbox cannot prerender the data-dependent sitemap. Build verification requires a network-enabled environment; the build passed there with the current Supabase configuration.
