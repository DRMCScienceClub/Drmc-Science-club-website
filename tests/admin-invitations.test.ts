import assert from "node:assert/strict";
import { test } from "node:test";
import { invitationKindForAccount, invitationLinkState, invitationOtpTypeAllowed, invitationTokenDigest, invitationTokenMatches, newInvitationChallenge, validatedSiteOrigin } from "../src/lib/auth/admin-invitation-utils";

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

test("expired invitation resends with a new challenge for the same pending Auth user", () => {
  const old = newInvitationChallenge();
  const renewed = newInvitationChallenge();
  const earlier = [{ kind: "new", status: "pending" }];
  assert.equal(invitationKindForAccount(true, earlier), "new");
  assert.notEqual(renewed.id, old.id);
  assert.notEqual(renewed.nonce, old.nonce);
  assert.equal(invitationTokenMatches(invitationTokenDigest(old.nonce), renewed.nonce), false);
  assert.equal(invitationOtpTypeAllowed("new", "signup"), true);
  assert.equal(invitationLinkState("pending", "2020-01-01", Date.parse("2021-01-01")), "expired");
  assert.equal(invitationLinkState("superseded", "2099-01-01"), "superseded");
  assert.equal(invitationLinkState("accepted", "2099-01-01"), "used");
});

test("multiple resends keep only the latest challenge eligible", () => {
  const first = newInvitationChallenge();
  const second = newInvitationChallenge();
  const third = newInvitationChallenge();
  assert.equal(new Set([first.id, second.id, third.id]).size, 3);
  assert.equal(new Set([first.nonce, second.nonce, third.nonce]).size, 3);
  assert.equal(invitationLinkState("superseded", null), "superseded");
  assert.equal(invitationLinkState("revoked", null), "revoked");
  assert.equal(invitationKindForAccount(true, [{ kind: "new", status: "superseded" }, { kind: "new", status: "pending" }]), "new");
  assert.equal(invitationKindForAccount(true, [{ kind: "new", status: "accepted" }]), "existing");
  assert.equal(invitationOtpTypeAllowed("existing", "signup"), false);
  assert.equal(invitationOtpTypeAllowed("existing", "magiclink"), true);
});

test("administrator invitation expiry is exclusive at the exact boundary", () => {
  const boundary = Date.parse("2026-12-14T12:00:00.000Z");
  const expiresAt = new Date(boundary).toISOString();
  assert.equal(invitationLinkState("pending", expiresAt, boundary - 1), "pending");
  assert.equal(invitationLinkState("pending", expiresAt, boundary), "expired");
  assert.equal(invitationLinkState("pending", expiresAt, boundary + 1), "expired");
  assert.equal(invitationLinkState("superseded", expiresAt, boundary - 1), "superseded");
});
