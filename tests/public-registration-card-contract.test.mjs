import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import test from "node:test";

const migration=readFileSync(new URL("../supabase/migrations/202612230002_public_registration_card_lookup.sql",import.meta.url),"utf8");
const card=readFileSync(new URL("../src/app/(public)/festival-registration/card/[id]/page.tsx",import.meta.url),"utf8");
const lookup=readFileSync(new URL("../src/app/(public)/festival-registration/lookup.tsx",import.meta.url),"utf8");

test("public card lookup is exact, rate limited and service-role only",()=>{
  assert.match(migration,/where registration_number=p_number/);
  assert.match(migration,/festival_card_lookup_attempts[\s\S]+created_at>now\(\)-interval '1 minute'/);
  assert.match(migration,/alter table public\.festival_card_lookup_attempts enable row level security/);
  assert.match(migration,/revoke all on function public\.lookup_festival_card_by_number\(text,text,text\) from public,anon,authenticated,service_role/);
  assert.match(migration,/grant execute on function public\.lookup_festival_card_by_number\(text,text,text\) to service_role/);
  assert.match(card,/lookup_festival_card_by_number/);
  assert.match(card,/if\(!token\)notFound\(\)/);
});

test("individual and team card fields exclude private contacts and cannot change participation",()=>{
  assert.match(migration,/coalesce\(target\.group_id,target\.id\)/);
  assert.match(migration,/'number',target\.registration_number/);
  assert.match(migration,/'members',\(select coalesce\(jsonb_agg/);
  assert.doesNotMatch(migration,/jsonb_build_object\('(?:email|phone|contact_email|contact_phone|private_note)'/i);
  assert.doesNotMatch(migration,/\bupdate public\.festival_registrations\b/i);
  assert.doesNotMatch(card,/respondToPlace|confirm_festival_registration|cancel_festival_registration/);
});

test("find my registration supports number and contact searches without a lookup code",()=>{
  assert.match(lookup,/\^\[A-Z0-9\]\{10,20\}\$/);
  assert.match(lookup,/value="email"/);
  assert.match(lookup,/value="phone"/);
  assert.match(lookup,/searchRegistrationCards/);
  assert.doesNotMatch(lookup,/requestLookupCode|verifyLookupCode|respondToPlace/i);
  assert.equal(existsSync(new URL("../src/app/(public)/festival-registration/actions.ts",import.meta.url)),false);
});

const contactMigration=readFileSync(new URL("../supabase/migrations/202612240001_registration_contact_card_lookup.sql",import.meta.url),"utf8");
const contactAction=readFileSync(new URL("../src/app/(public)/festival-registration/contact-lookup-action.ts",import.meta.url),"utf8");
test("contact searches are exact, limited, paged, and return no private fields",()=>{
  assert.match(contactMigration,/lower\(r\.contact_email\)=p_lookup/);
  assert.match(contactMigration,/r\.contact_phone=p_lookup/);
  assert.match(contactMigration,/limit 11 offset \(p_page\*10\)/);
  assert.match(contactMigration,/created_at>now\(\)-interval '1 hour'/);
  assert.match(contactMigration,/revoke all on function public\.lookup_festival_cards_by_contact[\s\S]+from public,anon,authenticated,service_role/);
  assert.doesNotMatch(contactMigration,/jsonb_build_object\([\s\S]*?'(?:email|phone|contact_email|contact_phone)',/i);
  assert.doesNotMatch(contactMigration,/update public\.festival_registrations/i);
  assert.match(contactAction,/normalized=phone.startsWith\("01"\)/);
  assert.match(contactAction,/8801\[3-9\]\[0-9\]\{8\}/);
});
