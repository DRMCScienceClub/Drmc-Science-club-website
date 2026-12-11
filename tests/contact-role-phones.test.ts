import assert from "node:assert/strict";
import test from "node:test";
import {
  approvedRoleContacts,
  displayBangladeshMobile,
  parsePrivateRoleContacts,
  parsePublicRoleContacts,
} from "../src/lib/content/contact-phones";

test("new role contacts are blank and hidden by default", () => {
  const contacts = parsePrivateRoleContacts({});
  assert.deepEqual(approvedRoleContacts(contacts), []);
  assert.equal(contacts.clubModerator.showPublicly, false);
  assert.equal(contacts.clubPresident.showPublicly, false);
  assert.equal(contacts.webDevelopmentSecretary.showPublicly, false);
});

test("only individually approved valid numbers enter public settings", () => {
  const contacts = parsePrivateRoleContacts({
    clubModerator: { phone: "01712-345678", showPublicly: true },
    clubPresident: { phone: "+880 1812 345678", showPublicly: false },
    webDevelopmentSecretary: { phone: "not a number", showPublicly: true },
  });
  const publicContacts = approvedRoleContacts(contacts);
  assert.deepEqual(publicContacts.map(({ role, phone }) => [role, phone]), [["clubModerator", "+8801712345678"]]);
  assert.equal(publicContacts[0].displayPhone, "01712 345678");
  assert.equal(contacts.webDevelopmentSecretary.showPublicly, false);
});

test("public reader accepts only known roles with Bangladesh mobile numbers", () => {
  const rows = parsePublicRoleContacts([
    { role: "clubPresident", phone: "+8801812345678" },
    { role: "unknown", phone: "+8801712345678" },
    { role: "clubModerator", phone: "123" },
  ]);
  assert.deepEqual(rows.map(({ role }) => role), ["clubPresident"]);
  assert.equal(displayBangladeshMobile("+8801812345678"), "01812 345678");
});

test("each approved role appears independently and hiding one removes it", () => {
  const all = parsePrivateRoleContacts({
    clubModerator: { phone: "01712345678", showPublicly: true },
    clubPresident: { phone: "01812345678", showPublicly: true },
    webDevelopmentSecretary: { phone: "01912345678", showPublicly: true },
  });
  assert.deepEqual(approvedRoleContacts(all).map(({ role }) => role), [
    "clubModerator", "clubPresident", "webDevelopmentSecretary",
  ]);
  all.clubPresident.showPublicly = false;
  assert.deepEqual(approvedRoleContacts(all).map(({ role }) => role), [
    "clubModerator", "webDevelopmentSecretary",
  ]);
  all.clubModerator.phone = "";
  assert.deepEqual(approvedRoleContacts(all).map(({ role }) => role), ["webDevelopmentSecretary"]);
});
