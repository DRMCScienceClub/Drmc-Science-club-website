import { slugify } from "./resources";

/** Reserve saved IDs first, including those belonging to later rows. */
export function assignSegmentSlugs<T extends { slug?: string; title?: string }>(segments: T[]) {
  const owners = new Map<string, number>();
  const existing = segments.map((segment, index) => {
    const slug = slugify(segment.slug ?? "").replace(/-+$/, "");
    if (slug && !owners.has(slug)) owners.set(slug, index);
    return slug;
  });
  const used = new Set(owners.keys());
  return segments.map((segment, index) => {
    const saved = existing[index];
    if (owners.get(saved) === index) return { ...segment, slug: saved };
    const base = slugify(segment.title ?? "").replace(/-+$/, "") || "segment";
    let slug = base;
    for (let number = 2; used.has(slug); number++) {
      const suffix = "-" + number;
      slug = base.slice(0, 120 - suffix.length).replace(/-+$/, "") + suffix;
    }
    used.add(slug);
    return { ...segment, slug };
  });
}
