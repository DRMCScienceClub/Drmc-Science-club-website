import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {counts,initialFilters,matching,printRows,sheetPages} from "../src/app/admin/participants/model";
import {registrationRules,categoriesForClass,registrationClasses} from "../src/lib/segment-registration";
const rows=Array.from({length:66},(_,i)=>({
  id:"reg-"+i,number:"NC01S"+String(i).padStart(8,"0"),grade:"1",usesCategories:true,festivalId:"f"+(i%2),festival:"Festival "+(i%2),segment:"s"+(i%3),event:"Event "+(i%3),
  category:i%2?"Junior":"Senior",name:"Participant "+i,institution:"Institution "+(i%2),
  team:i%2?"Orbits":"",status:i===65?"cancelled":"registered",person:i===0?null:String(i%10),
  created:String(i).padStart(3,"0"),session:"",venue:""
}));
test("filter, search, sort and count the whole registration snapshot",()=>{
  const all=matching(rows,initialFilters);
  assert.equal(all.length,65);
  assert.equal(matching(rows,{...initialFilters,status:""}).length,66);
  assert.equal(matching(rows,{...initialFilters,status:"cancelled"}).length,1);
  for(const search of ["REG-12","NC01S00000012","Participant 12","Institution 1","orbits"])
    assert.ok(matching(rows,{...initialFilters,search}).length);
  const filtered=matching(rows,{...initialFilters,festivalId:"f1",segment:"s1",category:"Junior",sort:"newest"});
  assert.ok(filtered.length && filtered.every(r=>r.festivalId==="f1"&&r.segment==="s1"&&r.category==="Junior"));
  assert.ok(filtered[0].created>filtered[1].created);
  assert.equal(matching(rows,{...initialFilters,search:"absent"}).length,0);
  assert.deepEqual(counts(all),{people:10,unlinked:1,teams:1});
});
test("participant deletion stays behind the super-admin RPC and preserves team links",()=>{
  const action=readFileSync("src/app/admin/participants/actions.ts","utf8");
  const migration=readFileSync("supabase/migrations/202612050014_participant_deletion.sql","utf8");
  assert.match(action,/requireRole\(\["super_admin"\]/);
  assert.match(migration,/current_admin_role\(\) is distinct from 'super_admin'::public\.app_role/);
  assert.match(migration,/update public\.festival_registrations set group_id=replacement/);
  assert.match(migration,/insert into public\.audit_logs/);
  assert.doesNotMatch(migration,/grant delete on public\.festival_registrations/i);
});
test("selected IDs span list pages; all filtered rows print exactly once in grouped sheets",()=>{
  const all=matching(rows,initialFilters);
  const selected=new Set([all[0].id,all[54].id,rows[65].id]);
  assert.deepEqual(printRows(all,selected).map(r=>r.id),[all[0].id,all[54].id]);
  const pages=sheetPages(printRows(all,null));
  assert.deepEqual(pages.flat().map(r=>r.id).sort(),all.map(r=>r.id).sort());
  assert.ok(pages.length<all.length/4,"mixed groups share sheets instead of printing one row per page");
  assert.ok(pages.every(p=>p.length>0));
  assert.deepEqual(sheetPages([]),[]);
  const long=rows.map(r=>({...rows[0],id:r.id,name:"W".repeat(120),institution:"W".repeat(180),team:"W".repeat(100)}));
  assert.ok(sheetPages(long).length>10);
});
test("short lists and sparse segment groups use the same sheet",()=>{
  const sparse=rows.slice(0,6).map((r,i)=>({...r,festivalId:`festival-${i}`,segment:`segment-${i}`,category:`category-${i}`}));
  assert.equal(sheetPages(sparse).length,1);
  assert.deepEqual(sheetPages(sparse).flat().map(r=>r.id),sparse.map(r=>r.id));
  assert.equal(sheetPages(sparse.slice(0,1)).length,1);
});
test("directory requires the server role gate before reading; migration grants only reviewer reads",()=>{
  const route=readFileSync("src/app/admin/participants/page.tsx","utf8");
  assert.match(route,/await requireRole\(\["super_admin","editor"\]/);
  assert.ok(route.indexOf("await requireRole")<route.indexOf("await createSupabaseServerClient"));
  const migration=readFileSync("supabase/migrations/202612040010_participant_lists.sql","utf8");
  assert.match(migration,/for select to authenticated\s+using \(public.current_admin_role\(\) in \('super_admin','editor'\)\)/);
  assert.doesNotMatch(migration,/grant (insert|update|delete|all) on public.festival_registrations/i);
});
test("segment classes and category mappings are explicit",()=>{
  assert.equal(registrationClasses.length,13);
  const rules=registrationRules({registrationMode:"individual",eligibleClasses:["1","University"],categoryRules:[{name:"Senior",classes:["1"]},{name:"Junior",classes:["University"]}]});
  assert.ok(rules);
  assert.deepEqual(categoriesForClass(rules,"1"),["Senior"]);
  assert.deepEqual(categoriesForClass(rules,"University"),["Junior"]);
  const overlapping=registrationRules({registrationMode:"individual",eligibleClasses:["1"],categoryRules:[{name:"Primary",classes:["1"]},{name:"Junior",classes:["1"]}]});
  assert.deepEqual(overlapping&&categoriesForClass(overlapping,"1"),["Primary","Junior"]);
  assert.equal(registrationRules({registrationMode:"individual",eligibleClasses:["1"],categoryRules:[{name:"Senior",classes:["12"]}]}),null);
  assert.equal(registrationRules({registrationMode:"team",minMembers:2,maxMembers:3,eligibleClasses:["9","10"],categoryRules:[]})?.team,true);
});
