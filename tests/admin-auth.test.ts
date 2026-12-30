import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import test from "node:test";
import {safeAdminReturnPath} from "../src/lib/auth/safe-return-path";
import {isPublicAdminPath} from "../src/lib/auth/public-admin-path";

const root=process.cwd();
const source=(path:string)=>readFileSync(join(root,path),"utf8");

test("forgot password is reachable before login without opening other admin routes",()=>{
  assert.equal(isPublicAdminPath("/admin/login"),true);
  assert.equal(isPublicAdminPath("/admin/forgot-password"),true);
  for(const path of ["/admin", "/admin/users", "/admin/forgot-password/anything", "/admin/login/anything"])
    assert.equal(isPublicAdminPath(path),false,path);
});

test("post-login return paths stay inside protected admin routes",()=>{
  assert.equal(safeAdminReturnPath("/admin"),"/admin");
  assert.equal(safeAdminReturnPath("/admin/festivals?status=draft"),"/admin/festivals?status=draft");
  for(const value of ["https://evil.example","//evil.example","/admin//evil.example",
    "/admin\\evil.example","/administrator","/admin/login","/admin/%2f%2fevil.example",
    "/admin/../public","/admin\nX: yes"]){
    assert.equal(safeAdminReturnPath(value),"/admin",value);
  }
});

test("admin entry points and private data actions have explicit server gates",()=>{
  for(const path of [
    "src/app/admin/page.tsx","src/app/admin/[resource]/page.tsx",
    "src/app/admin/[resource]/new/page.tsx","src/app/admin/[resource]/[id]/edit/page.tsx",
    "src/app/admin/[resource]/[id]/preview/page.tsx","src/app/admin/users/page.tsx",
    "src/app/admin/media/page.tsx","src/app/admin/participants/page.tsx",
    "src/app/admin/participants/spot/print/page.tsx","src/app/admin/participants/spot/page.tsx",
    "src/app/admin/participants/spot/new/[slug]/[segmentId]/page.tsx","src/app/admin/participants/desk/actions.ts","src/app/admin/applications/page.tsx",
    "src/app/admin/applications/[id]/page.tsx","src/app/admin/submissions/page.tsx",
    "src/app/admin/audit/page.tsx","src/app/admin/settings/contact/page.tsx",
  ])assert.match(source(path),/await require(Admin|Role)\(/,path);
  assert.match(source("src/app/admin/applications/actions.ts"),/searchApplications[^]*?await requireRole\(\["super_admin", "editor"\]/);
  assert.match(source("src/app/api/admin/media/route.ts"),/await getAdminIdentity\(\)/);
  assert.match(source("src/lib/auth/authorization.ts"),/auth\.getUser\(\)/);
});
