import assert from "node:assert/strict";
import test from "node:test";
import {
  isLocalDevelopmentRequest,
  isLocalTestContact,
  localTestCodeHashInput,
  LOCAL_TEST_CODE,
} from "../src/lib/local-registration-test";

test("the shortcut is available only from a local development host", () => {
  for (const host of ["localhost:3000", "127.0.0.1:3421", "[::1]:3000"]) {
    assert.equal(isLocalDevelopmentRequest("development", host), true);
    assert.equal(isLocalDevelopmentRequest("production", host), false);
  }
  for (const host of ["drmcsc.org", "www.drmcsc.org", "localhost.evil.test", "192.168.0.106:3000", null]) {
    assert.equal(isLocalDevelopmentRequest("development", host), false);
  }
});

test("the shortcut requires exactly one participant with both test contact fields", () => {
  const testMember = {email:"admin@gmail.com",phone:"01999999999"};
  assert.equal(isLocalTestContact([testMember],""),true);
  assert.equal(isLocalTestContact([{...testMember,phone:"01999999998"}],""),false);
  assert.equal(isLocalTestContact([{...testMember,email:"other@example.com"}],""),false);
  assert.equal(isLocalTestContact([testMember,testMember],""),false);
  assert.equal(isLocalTestContact([testMember],"Team"),false);
});

test("the local code uses a different hash input from ordinary verification", () => {
  const reference="a".repeat(64);
  assert.equal(LOCAL_TEST_CODE,"000000");
  assert.notEqual(localTestCodeHashInput(reference),`festival-confirmation-code:${reference}:${LOCAL_TEST_CODE}`);
});
