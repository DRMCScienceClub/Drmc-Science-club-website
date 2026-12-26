import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const migration=readFileSync(new URL("../supabase/migrations/202612260001_pending_festival_registration.sql",import.meta.url),"utf8");
const action=readFileSync(new URL("../src/app/(public)/festivals/[slug]/registration-action.ts",import.meta.url),"utf8");

test("new submissions stage privately without issuing a registration number",()=>{
  assert.match(action,/rpc\("create_pending_festival_registration"/);
  assert.doesNotMatch(action,/rpc\("register_festival_roster"/);
  assert.match(migration,/create table public\.pending_festival_registrations/);
  assert.match(migration,/enable row level security/g);
  assert.match(migration,/revoke all on public\.pending_festival_registrations,public\.pending_festival_members,public\.pending_festival_codes from public,anon,authenticated,service_role/);
});

test("verification is the only path that creates the final roster and consumes its code",()=>{
  const create=migration.split("create function public.create_pending_festival_registration")[1].split("create function public.pending_festival_roster")[0];
  const verify=migration.split("create function public.verify_pending_festival_code")[1];
  assert.doesNotMatch(create,/register_festival_roster\(/);
  assert.match(verify,/receipt:=public\.register_festival_roster\(/);
  assert.match(verify,/update public\.pending_festival_codes set consumed_at=now\(\)/);
  assert.match(verify,/update public\.pending_festival_registrations set finalized_id=receipt/);
  assert.match(verify,/if p\.finalized_id is not null then return 'already_confirmed'/);
  assert.match(verify,/if p\.expires_at<=now\(\) then return 'expired'/);
  assert.match(verify,/return 'already_registered'/);
});
