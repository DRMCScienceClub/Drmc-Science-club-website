import assert from "node:assert/strict";
import test from "node:test";
import nextConfig from "../next.config";
import { PRODUCTION_SITE_ORIGIN } from "../src/lib/site-origin";

test("old host redirects to HTTPS www without a reverse rule", async () => {
  const redirects = await nextConfig.redirects?.();
  assert.ok(redirects);
  const apex = redirects.find((rule) => rule.has?.some((condition) => condition.type === "host" && condition.value === "drmcsc.org"));
  assert.equal(apex?.destination, `${PRODUCTION_SITE_ORIGIN}/:path*`);
  assert.equal(apex?.permanent, true);
  assert.equal(redirects.some((rule) => rule.has?.some((condition) => condition.type === "host" && condition.value === "www.drmcsc.org")), false);
  // Next.js forwards the incoming query string for redirects without a destination query.
  assert.equal(new URL("/festivals/2025?ref=a%26b", PRODUCTION_SITE_ORIGIN).toString(), "https://www.drmcsc.org/festivals/2025?ref=a%26b");
});
