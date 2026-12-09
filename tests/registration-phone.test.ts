import assert from "node:assert/strict";
import test from "node:test";
import {normalizeContactPhone} from "../src/lib/registration-phone";

test("normalizes valid Bangladesh mobile numbers without losing the prefix",()=>{
  assert.equal(normalizeContactPhone("01712345678"),"+8801712345678");
  assert.equal(normalizeContactPhone("+8801712345678"),"+8801712345678");
  assert.equal(normalizeContactPhone("017-1234 5678"),"+8801712345678");
  assert.equal(normalizeContactPhone("+880 171-234-5678"),"+8801712345678");
});

test("rejects missing, malformed and non-mobile numbers",()=>{
  for(const value of [""," ","01112345678","0171234567","8801712345678","+88017123456789","01712abc678","+8801712345678 ext 2"])
    assert.equal(normalizeContactPhone(value),null,value);
});

test("shared guardian numbers are accepted without a uniqueness rule",()=>{
  assert.equal(normalizeContactPhone("01712345678"),normalizeContactPhone("+8801712345678"));
});
