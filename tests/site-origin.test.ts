import assert from "node:assert/strict";
import { test } from "node:test";
import { administratorConfirmUrl, administratorResetUrl, configuredSiteOrigin, participantConfirmationUrl, PRODUCTION_SITE_ORIGIN, validatedSiteOrigin } from "../src/lib/site-origin";
import { isIndexableFestivalSlug } from "../src/lib/search-index";

test("official production origin and local/preview overrides", () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  const previousVercelEnv = process.env.VERCEL_ENV;
  try {
    delete process.env.VERCEL_ENV;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    assert.equal(configuredSiteOrigin(), "https://www.drmcsc.org");
    assert.equal(PRODUCTION_SITE_ORIGIN, "https://www.drmcsc.org");
    assert.equal(administratorConfirmUrl(), "https://www.drmcsc.org/auth/confirm");
    assert.equal(administratorResetUrl(), "https://www.drmcsc.org/auth/reset-password");
    assert.equal(participantConfirmationUrl("ref & 1"), "https://www.drmcsc.org/festival-registration/confirm?ref=ref+%26+1");
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000/";
    assert.equal(configuredSiteOrigin(), "http://localhost:3000");
    assert.equal(administratorConfirmUrl(), "http://localhost:3000/auth/confirm");
    assert.equal(participantConfirmationUrl("local"), "http://localhost:3000/festival-registration/confirm?ref=local");
    process.env.NEXT_PUBLIC_SITE_URL = "https://preview.example.org";
    assert.equal(configuredSiteOrigin(), "https://preview.example.org");
    assert.equal(validatedSiteOrigin("https://www.drmcsc.org/"), "https://www.drmcsc.org");
    assert.equal(validatedSiteOrigin("https://drmcsc.org/"), "https://drmcsc.org");
    process.env.VERCEL_ENV = "production";
    process.env.NEXT_PUBLIC_SITE_URL = "https://drmcsc.org";
    assert.equal(configuredSiteOrigin(), PRODUCTION_SITE_ORIGIN);
    assert.equal(administratorConfirmUrl(), "https://www.drmcsc.org/auth/confirm");
  } finally {
    if (previousVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previousVercelEnv;
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  }
});

test("site origin rejects paths, credentials and insecure public HTTP", () => {
  for (const value of ["https://drmcsc.org/path", "https://user:pass@drmcsc.org", "http://drmcsc.org", "https://drmcsc.org?x=1"]) {
    assert.throws(() => validatedSiteOrigin(value));
  }
});

test("published CMS test festival paths are not indexable", () => {
  assert.equal(isIndexableFestivalSlug("test"), false);
  assert.equal(isIndexableFestivalSlug("test-event"), false);
  assert.equal(isIndexableFestivalSlug("test_event"), false);
  assert.equal(isIndexableFestivalSlug("national-science-festival"), true);
});
