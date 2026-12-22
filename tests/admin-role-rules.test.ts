import assert from "node:assert/strict";
import test from "node:test";
import { mayAssignRole, mayManageAccount } from "../src/lib/auth/admin-role-rules";

test("executive admins manage editorial roles but cannot grant or alter super admins",()=>{
  assert.equal(mayAssignRole("executive_admin","editor"),true);
  assert.equal(mayAssignRole("executive_admin","executive_admin"),true);
  assert.equal(mayAssignRole("executive_admin","super_admin"),false);
  assert.equal(mayManageAccount("executive_admin","super_admin"),false);
  assert.equal(mayManageAccount("executive_admin","editor"),true);
  assert.equal(mayManageAccount("executive_admin","executive_admin"),true);
});

test("only super admins can grant and manage super admins",()=>{
  assert.equal(mayAssignRole("super_admin","super_admin"),true);
  assert.equal(mayManageAccount("super_admin","super_admin"),true);
  assert.equal(mayAssignRole("editor","editor"),false);
  assert.equal(mayManageAccount("contributor","editor"),false);
});
