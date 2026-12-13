import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleAdministratorProfiles } from "../src/lib/auth/admin-account-list";

const profiles = [
  { id: "owner", is_active: true },
  { id: "pending", is_active: false },
  { id: "accepted", is_active: true },
  { id: "revoked", is_active: false },
  { id: "expired", is_active: false },
];

test("invited Auth users stay out of administrator accounts until acceptance", () => {
  const invitations = [
    { auth_user_id: "pending", status: "pending", expires_at: "2099-01-01" },
    { auth_user_id: "accepted", status: "accepted", expires_at: "2099-01-01" },
    { auth_user_id: "revoked", status: "revoked", expires_at: "2099-01-01" },
    { auth_user_id: "expired", status: "pending", expires_at: "2000-01-01" },
  ];
  assert.deepEqual(visibleAdministratorProfiles(profiles, invitations).map((profile) => profile.id), ["owner", "accepted"]);
});
