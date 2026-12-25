/** Published CMS test fixtures can remain accessible without entering search results. */
export function isIndexableFestivalSlug(slug: string): boolean {
  return !/^test(?:$|[-_])/i.test(slug);
}
