import assert from "node:assert/strict";
import test from "node:test";
import { isPaidRegistrationFee, normalizeBkashTransactionId } from "../src/lib/bkash-transaction";

test("paid segments require a bKash transaction ID", () => {
  for (const fee of ["200", "BDT 200", "500.00"]) {
    assert.equal(isPaidRegistrationFee(fee), true, fee);
  }
  for (const fee of [undefined, "", "Free", "0", "BDT 0", "0.00"]) {
    assert.equal(isPaidRegistrationFee(fee), false, String(fee));
  }
});

test("transaction IDs are normalized and checked", () => {
  assert.equal(normalizeBkashTransactionId(" ab12cd34 "), "AB12CD34");
  assert.equal(normalizeBkashTransactionId(""), null);
  assert.equal(normalizeBkashTransactionId("bad id"), null);
  assert.equal(normalizeBkashTransactionId("ABC"), null);
});
