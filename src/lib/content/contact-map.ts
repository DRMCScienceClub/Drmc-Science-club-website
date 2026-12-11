// Exact DRMC SCIENCE CLUB listing supplied by the site administrator.
export const defaultContactMapEmbedUrl = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3651.523156300197!2d90.36700711176258!3d23.764377978572075!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3755c1b71e5e3923%3A0x129c16a81465aa19!2sDRMC%20SCIENCE%20CLUB!5e0!3m2!1sen!2sbd!4v1797008251473!5m2!1sen!2sbd";

/** Only Google Maps links may be used for the external location action. */
export function parseGoogleMapsLocation(value: string): { link: string } | null {
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  const isGoogle = ["google.com", "www.google.com", "maps.google.com"].includes(host);
  const isShort = host === "maps.app.goo.gl";
  if (!isGoogle && !isShort) return null;
  if (isShort) return { link: url.toString() };
  if (url.pathname !== "/" && !url.pathname.startsWith("/maps")) return null;
  return { link: url.toString() };
}

/** Accept only Google's no-key Share → Embed a map URL, never arbitrary iframe HTML. */
export function parseGoogleMapsEmbedUrl(value: string): string | null {
  if (!value || value.length > 6000) return null;
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.hash) return null;
  if (!["www.google.com", "google.com"].includes(url.hostname.toLowerCase()) || url.pathname !== "/maps/embed") return null;
  const pb = url.searchParams.get("pb");
  if (!pb || !/^![^\u0000-\u001f\u007f]{19,}$/.test(pb)) return null;
  if ([...url.searchParams.keys()].some((key) => key !== "pb" && key !== "hl")) return null;
  return url.toString();
}

export function googleMapsPlaceIdsMatch(placeUrl: string, embedUrl: string): boolean | null {
  const place = parseGoogleMapsLocation(placeUrl);
  const embed = parseGoogleMapsEmbedUrl(embedUrl);
  if (!place || !embed) return null;
  const placeId = new URL(place.link).pathname.match(/!1s([^!/]+)/)?.[1] ?? "";
  const embedId = new URL(embed).searchParams.get("pb")?.match(/!1s([^!]+)/)?.[1] ?? "";
  if (!placeId || !embedId) return null;
  return placeId === embedId;
}

export function addressMapLink(addressLines: readonly string[]): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressLines.join(", "))}`;
}
