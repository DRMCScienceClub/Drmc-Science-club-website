import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const migration=readFileSync(new URL("../supabase/migrations/202612090023_registration_confirmation.sql",import.meta.url),"utf8");
const lookup=readFileSync(new URL("../src/app/(public)/festival-registration/actions.ts",import.meta.url),"utf8");
const delivery=readFileSync(new URL("../src/lib/registration-lookup.ts",import.meta.url),"utf8");

test("confirmation challenges are separate from lookup and private to the server",()=>{
  assert.match(migration,/create table public\.festival_confirmation_challenges/);
  assert.match(migration,/alter table public\.festival_confirmation_challenges enable row level security/);
  assert.match(migration,/revoke all on public\.festival_confirmation_challenges from public,anon,authenticated,service_role/);
  assert.doesNotMatch(migration,/grant [^;]+ on public\.festival_confirmation_challenges to (anon|authenticated)/i);
  assert.match(migration,/where registration_id=r\.id[\s\S]+order by created_at desc limit 1 for update/);
  assert.match(migration,/c\.code_hash<>p_code_hash/);
  assert.match(migration,/r\.verification_expires_at<=now\(\)/);
  assert.match(migration,/participation_accepted_at=now\(\),verification_expires_at=null where id=r\.id/);
  assert.match(migration,/festival_lookup_grants\(token_hash,email,expires_at\)[\s\S]+interval '20 minutes'/);
});

test("general lookup remains consent-neutral and confirmation email keeps codes out of links",()=>{
  const generalVerify=lookup.slice(lookup.indexOf("export async function verifyLookupCode"),lookup.indexOf("export async function clearLookup"));
  assert.doesNotMatch(generalVerify,/respondToPlace|confirm_festival_registration|participation_accepted_at/);
  assert.match(delivery,/festival-registration\/confirm\?ref=\$\{encodeURIComponent\(input\.reference\)\}/);
  assert.doesNotMatch(delivery,/confirm\?[^`]*code=/);
});
