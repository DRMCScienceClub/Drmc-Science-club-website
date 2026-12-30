import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RegistrationCardContent } from "../src/components/features/registration-card";
import { campusAmbassadorQrUrl } from "../src/lib/registration-qr";

test("online ID card retains its participant details and no longer embeds a QR", () => {
  const html = renderToStaticMarkup(
    createElement(RegistrationCardContent, {
      card: {
        number: "PC04S00000017",
        status: "Confirmed",
        festival: "Festival",
        segment: "Math",
        team: "",
        members: [{ name: "Test Student", institution: "College", grade: "4", category: "Primary" }],
      },
    }),
  );
  assert.match(html, /PC04S00000017/);
  assert.match(html, /Test Student/);
  assert.doesNotMatch(html, /club-qr-frame|data:image|Scan to open/);
});

test("previous CA links still open the CA page only", () => {
  for (const id of ["CA-012345ABCDEF", "CA-12345678"])
    assert.equal(campusAmbassadorQrUrl(id), "https://www.drmcsc.org/q/" + id);
  assert.throws(() => campusAmbassadorQrUrl("CA-invalid"));
  const legacy = readFileSync("src/app/(public)/q/[reference]/page.tsx", "utf8");
  assert.match(legacy, /festival-registration\/ca/);
  assert.doesNotMatch(legacy, /festival-registration\/card/);
});
