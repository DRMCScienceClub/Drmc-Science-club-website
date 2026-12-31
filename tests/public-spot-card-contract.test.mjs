import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const sql=readFileSync(new URL("../supabase/migrations/202612310001_public_spot_registration_cards.sql",import.meta.url),"utf8");
const success=readFileSync(new URL("../src/app/admin/participants/spot/new/[slug]/[segmentId]/spot-entry.tsx",import.meta.url),"utf8");

test("public lookup includes only confirmed real spot registrations",()=>{
  assert.match(sql,/from public\.festival_registrations\s+where not is_test and \(email_verification_state <> 'desk'/);
  assert.match(sql,/email_verification_state='desk' and status='registered' and desk_confirmed_at is not null/);
  assert.match(sql,/from public\.findable_registration_cards where registration_number=p_number/);
  assert.match(sql,/from public\.findable_registration_cards r/);
  assert.match(sql,/email_verification_state in \('verified','desk'\)/);
  assert.match(sql,/member\.email_verification_state not in \('verified','desk'\)/);
  assert.doesNotMatch(sql,/create or replace view public\.non_desk_registration_cards/);
});

test("public card retains the existing lookup limits, excludes private fields and is printable",()=>{
  assert.match(sql,/festival_card_lookup_attempts[\s\S]+created_at>now\(\)-interval '1 minute'/);
  assert.match(sql,/limit 11 offset \(p_page\*10\)/);
  assert.match(sql,/revoke all on function public\.lookup_festival_card_by_number\(text,text,text\) from public,anon,authenticated,service_role/);
  assert.match(sql,/grant execute on function public\.lookup_festival_card_by_number\(text,text,text\) to service_role/);
  assert.doesNotMatch(sql,/'(?:contact_email|contact_phone|private_note)'\s*,/i);
  assert.match(success,/festival-registration\/card\/\$\{encodeURIComponent\(m\.number\)\}/);
});
