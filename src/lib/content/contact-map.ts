/** Only Google Maps links may be used for the public map and external action. */
export function parseGoogleMapsLocation(value: string): { link: string; embed: string | null } | null {
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  const isGoogle = ["google.com", "www.google.com", "maps.google.com"].includes(host);
  const isShort = host === "maps.app.goo.gl";
  if (!isGoogle && !isShort) return null;
  if (isShort) return { link: url.toString(), embed: null };
  if (url.pathname !== "/" && !url.pathname.startsWith("/maps")) return null;
  let query = (url.searchParams.get("q") || url.searchParams.get("query") || "").trim();
  if (!query && url.pathname.startsWith("/maps/place/")) {
    // Place links contain a viewport and the actual place coordinates. Use the
    // final place pair so the embed matches the configured destination.
    const pairs = [...url.pathname.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];
    const place = pairs.at(-1);
    if (place) {
      const latitude = Number(place[1]);
      const longitude = Number(place[2]);
      if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) query = `${latitude},${longitude}`;
    }
  }
  const embed = query && query.length <= 500
    ? `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`
    : null;
  return { link: url.toString(), embed };
}

export function addressMapLink(addressLines: readonly string[]): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressLines.join(", "))}`;
}
