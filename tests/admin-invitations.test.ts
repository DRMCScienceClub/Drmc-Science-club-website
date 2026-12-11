import assert from "node:assert/strict";
import { test } from "node:test";
import { invitationTokenDigest, invitationTokenMatches, validatedSiteOrigin } from "../src/lib/auth/admin-invitation-utils";

test("invitation token matches only its own digest", () => {
  const digest = invitationTokenDigest("one-use-token");
  assert.equal(invitationTokenMatches(digest, "one-use-token"), true);
  assert.equal(invitationTokenMatches(digest, "another-token"), false);
  assert.equal(invitationTokenMatches("not-a-digest", "one-use-token"), false);
});

test("canonical invitation origin rejects unsafe URL shapes", () => {
  assert.equal(validatedSiteOrigin("https://drmc.example.org"), "https://drmc.example.org");
  assert.equal(validatedSiteOrigin("http://localhost:3000"), "http://localhost:3000");
  for (const value of ["http://example.org", "https://example.org/path", "https://example.org?x=1", "https://user:pass@example.org"]) {
    assert.throws(() => validatedSiteOrigin(value));
  }
});
