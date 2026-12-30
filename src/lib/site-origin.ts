/** The public production origin, shared by metadata, email links and redirects. */
export const PRODUCTION_SITE_ORIGIN = "https://www.drmcsc.org";

export function validatedSiteOrigin(raw: string | undefined): string {
  if (!raw) throw new Error("NEXT_PUBLIC_SITE_URL must be configured as a site origin.");
  const url = new URL(raw);
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an HTTPS site origin (or localhost for development).");
  }
  return url.origin;
}

export function configuredSiteOrigin(): string {
  if (process.env.VERCEL_ENV === "production") return PRODUCTION_SITE_ORIGIN;
  return validatedSiteOrigin(process.env.NEXT_PUBLIC_SITE_URL?.trim() || PRODUCTION_SITE_ORIGIN);
}

export function administratorConfirmUrl(): string {
  return new URL("/auth/confirm", configuredSiteOrigin()).toString();
}

export function administratorResetUrl(): string {
  return new URL("/auth/reset-password", configuredSiteOrigin()).toString();
}

export function participantConfirmationUrl(reference: string): string {
  const url = new URL("/festival-registration/confirm", configuredSiteOrigin());
  url.searchParams.set("ref", reference);
  return url.toString();
}
