import assert from "node:assert/strict";
import test from "node:test";
import { publicPhoneList } from "../src/lib/content/contact-phone-list";
import { approvedRoleContacts, parsePrivateRoleContacts, parsePublicRoleContacts } from "../src/lib/content/contact-phones";

const roles = parsePublicRoleContacts([
  { role: "clubModerator", phone: "+8801711111111" },
  { role: "clubPresident", phone: "+8801822222222" },
  { role: "webDevelopmentSecretary", phone: "+8801933333333" },
]);

test("phone list handles no, one, and three published role numbers", () => {
  assert.deepEqual(publicPhoneList([]), []);
  assert.deepEqual(publicPhoneList(roles.slice(0, 1)).map((x) => x.label), ["Club Moderator"]);
  assert.deepEqual(publicPhoneList(roles).map((x) => x.label), ["Club Moderator", "Club President", "Web Development Secretary"]);
});

test("role numbers are tap-to-call links and duplicate numbers are shown once", () => {
  const duplicated = publicPhoneList([...roles, { ...roles[0], role: "clubPresident", label: "Club President" }]);
  assert.equal(duplicated.length, 3);
  assert.equal(duplicated[0].href, "tel:+8801711111111");
});

test("role settings normalize local and international numbers and preserve visibility", () => {
  const stored = parsePrivateRoleContacts({
    clubModerator: { phone: "01711 111111", showPublicly: true },
    clubPresident: { phone: "+8801822222222", showPublicly: false },
    webDevelopmentSecretary: { phone: "01933-333333", showPublicly: true },
  });
  assert.equal(stored.clubModerator.phone, "+8801711111111");
  assert.equal(stored.clubPresident.phone, "+8801822222222");
  assert.equal(stored.webDevelopmentSecretary.phone, "+8801933333333");
  assert.equal(approvedRoleContacts(stored)[0].displayPhone, "+8801711111111");
  assert.deepEqual(approvedRoleContacts(stored).map((item) => item.label), ["Club Moderator", "Web Development Secretary"]);
  assert.deepEqual(publicPhoneList(parsePublicRoleContacts(approvedRoleContacts(stored))).map((item) => item.label), ["Club Moderator", "Web Development Secretary"]);
});

test("invalid role numbers are not published", () => {
  const stored = parsePrivateRoleContacts({ clubModerator: { phone: "12345", showPublicly: true } });
  assert.equal(stored.clubModerator.phone, "");
  assert.deepEqual(approvedRoleContacts(stored), []);
});
