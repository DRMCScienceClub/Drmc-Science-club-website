import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import QRCode from "qrcode";
import decode from "jsqr";
import {
  spotRules,
  caPayload,
  parseCaCode,
  segmentScanPath,
  spotUrl,
  feeLabel,
} from "../src/lib/spot-registration";
import { fixedCategoryRules } from "../src/lib/segment-registration";
import { mobileCamera } from "../src/app/admin/participants/desk/camera";

const segment = {
  title: "Robotics",
  registrationMode: "closed",
  spotMode: "team" as const,
  minMembers: 2,
  maxMembers: 4,
  spotEnabled: true,
  spotFee: 250,
  categoryRules: fixedCategoryRules(["Junior"]),
  eligibleClasses: ["6", "7", "8"],
};

test("spot is opt-in with independent closed online mode and explicit pricing", () => {
  assert.equal(spotRules({ ...segment, spotEnabled: false }), null);
  assert.equal(spotRules({ ...segment, spotFee: undefined }), null);
  assert.equal(spotRules({ ...segment, maxMembers: 1 }), null);
  assert.equal(spotRules({ ...segment, eligibleClasses: ["6"] }), null);
  assert.equal(spotRules(segment)?.team, true);
  assert.equal(spotRules({ ...segment, registrationMode: "" })?.team, true);
  assert.equal(spotRules(segment)?.fee, 250);
  assert.equal(feeLabel(0), "Free Registration");
  const olympiad = {
    ...segment,
    olympiadSection: true,
    olympiadEvents: [{ name: "Math", groups: ["Junior"], enabled: true }],
  };
  assert.equal(spotRules(olympiad), null);
  assert.equal(spotRules({ ...olympiad, olympiadPublished: true })?.fee, 0);
  assert.equal(spotRules({ ...olympiad, olympiadPublished: true })?.team, false);
});

test("only canonical segment QRs can open a local form, and CA codes stay separate", () => {
  const token = randomUUID(),
    ca = caPayload(token),
    url = spotUrl("spring-fest", "robotics");
  assert.equal(url, "https://www.drmcsc.org/admin/participants/spot/new/spring-fest/robotics");
  assert.equal(segmentScanPath(url), "/admin/participants/spot/new/spring-fest/robotics");
  for (const other of [
    ca,
    token,
    "DRMC:1:spot-registration:" + token,
    "PC04S00000017",
    url + "?x",
    url + "/..",
    url.replace("www.drmcsc.org", "example.org"),
    url.replace("spring-fest", "%2e%2e"),
    url.replace("https:", "http:"),
  ])
    assert.equal(segmentScanPath(other), null);
  assert.equal(parseCaCode(ca), token);
  assert.equal(parseCaCode(url), null);
  assert.equal(parseCaCode("ca-12345678", true), "CA-12345678");
  assert.equal(parseCaCode("PC04S00000017", true), null);
  assert.equal(parseCaCode("DRMC:1:spot-registration:" + token), null);
});

test("decoder recovers segment and CA codes with quiet zone and logo clearing", () => {
  for (const payload of [spotUrl("spring-fest", "robotics"), caPayload(randomUUID())]) {
    const modules = QRCode.create(payload, { errorCorrectionLevel: "H" }).modules;
    const side = (modules.size + 8) * 6;
    const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
    for (let y = 24; y < side - 24; y++)
      for (let x = 24; x < side - 24; x++) {
        if (
          Math.hypot(x - side / 2, y - side / 2) > side * 0.115 &&
          modules.get(Math.floor(y / 6) - 4, Math.floor(x / 6) - 4)
        ) {
          const i = (y * side + x) * 4;
          pixels.fill(0, i, i + 3);
        }
      }
    assert.equal(decode(pixels, side, side)?.data, payload);
  }
});

test("phone detection leaves desktop on manual selection", () => {
  assert.equal(mobileCamera("Linux x86_64 Chrome", 0), false);
  assert.equal(mobileCamera("Macintosh Safari", 0), false);
  assert.equal(mobileCamera("iPhone Safari", 5), true);
  assert.equal(mobileCamera("Android Chrome", 5), true);
});
