import assert from "node:assert/strict";
import test from "node:test";
import { publicPhoneList } from "../src/lib/content/contact-phone-list";
import { parsePublicRoleContacts } from "../src/lib/content/contact-phones";
import { normalizeGeneralContactPhone } from "../src/lib/content/contact-phones";

const roles = parsePublicRoleContacts([
  { role: "clubModerator", phone: "+8801711111111" },
  { role: "clubPresident", phone: "+8801822222222" },
  { role: "webDevelopmentSecretary", phone: "+8801933333333" },
]);

test("phone list handles no, one, and three published role numbers", () => {
  assert.deepEqual(publicPhoneList("", []), []);
  assert.deepEqual(publicPhoneList("", roles.slice(0, 1)).map((x) => x.label), ["Club Moderator"]);
  assert.deepEqual(publicPhoneList("", roles).map((x) => x.label), ["Club Moderator", "Club President", "Web Development Secretary"]);
});

test("general number appears once and role numbers are tap-to-call links", () => {
  const duplicate = publicPhoneList("01711 111111", roles);
  assert.equal(duplicate.length, 3);
  assert.equal(duplicate[0].href, "tel:+8801711111111");
  const distinct = publicPhoneList("01644 444444", roles);
  assert.equal(distinct.length, 4);
  assert.equal(distinct[0].label, "General enquiries");
});

test("general mobile input normalizes both formats and rejects invalid numbers", () => {
  assert.equal(normalizeGeneralContactPhone(""), "");
  assert.equal(normalizeGeneralContactPhone("01711 111111"), "+8801711111111");
  assert.equal(normalizeGeneralContactPhone("+88017-11111111"), "+8801711111111");
  assert.equal(normalizeGeneralContactPhone("+880 2 5815 3780"), "+880 2 5815 3780");
  assert.equal(normalizeGeneralContactPhone("12345"), null);
});
