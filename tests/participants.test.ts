import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {counts,initialFilters,matching,printRows,sheetPages} from "../src/app/admin/participants/model";
import {registrationRules,categoriesForClass,registrationClasses,classRanges,categoryForClass,fixedCategoryRules,projectTypesForCategory,projectTypesForGrade,validateRegistrationSelection} from "../src/lib/segment-registration";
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
test("permanent category boundaries include University and exclude classes 1 and 2",()=>{
  assert.deepEqual(registrationClasses,["3","4","5","6","7","8","9","10","11","12","University"]);
  assert.deepEqual(classRanges["Open to All"],registrationClasses);
  for(const [grade,category] of [["3","Primary"],["5","Primary"],["6","Junior"],["8","Junior"],["9","Secondary"],["10","Secondary"],["11","Senior"],["12","Senior"],["University","Senior"]])
    assert.equal(categoryForClass(grade),category);
  for(const grade of ["1","2","13",""])assert.equal(categoryForClass(grade),null);
  const fixed=fixedCategoryRules(["Primary","Senior"]);
  const rules=registrationRules({registrationMode:"individual",eligibleClasses:fixed.flatMap(rule=>rule.classes),categoryRules:fixed});
  assert.ok(rules);
  assert.deepEqual(categoriesForClass(rules,"3"),["Primary"]);
  assert.deepEqual(categoriesForClass(rules,"University"),["Senior"]);
  assert.deepEqual(categoriesForClass(rules,"6"),[]);
  assert.equal(registrationRules({registrationMode:"individual",eligibleClasses:["1"],categoryRules:[{name:"Primary",classes:["1"]}]}),null);
  assert.equal(validateRegistrationSelection({eligibleClasses:["1"],categoryRules:[{name:"Primary",classes:["1"]}]},[{grade:"3",category:"Primary"}],""),"invalid_eligibility");
});
test("Open to All is a single explicit category available to every supported class",()=>{
  const rules=fixedCategoryRules(["Open to All"]);
  const segment={registrationMode:"individual",eligibleClasses:rules.flatMap(rule=>rule.classes),categoryRules:rules};
  const valid=["3","12","University"];
  for(const grade of valid){
    assert.deepEqual(categoriesForClass(segment,grade),["Open to All"]);
    assert.equal(validateRegistrationSelection(segment,[{grade,category:"Open to All"}],""),null);
  }
  assert.deepEqual(categoriesForClass(segment,"2"),[]);
  assert.equal(validateRegistrationSelection(segment,[{grade:"2",category:"Open to All"}],""),"invalid_eligibility");
  const mixed=fixedCategoryRules(["Primary","Open to All"]);
  assert.deepEqual(categoriesForClass({categoryRules:mixed},"3"),["Primary","Open to All"]);
  assert.equal(validateRegistrationSelection({eligibleClasses:["3"],categoryRules:fixedCategoryRules(["Primary"])},[{grade:"3",category:"Open to All"}],""),"invalid_eligibility");
});
test("Project Display project types and direct submission selection validation",()=>{
  const rules=fixedCategoryRules(["Primary","Junior","Secondary","Senior"]);
  const segment={registrationMode:"team",registrationKind:"project-display",minMembers:2,maxMembers:3,eligibleClasses:rules.flatMap(rule=>rule.classes),categoryRules:rules};
  assert.equal(registrationRules(segment)?.team,true);
  assert.deepEqual(projectTypesForCategory("Primary","project-display"),[]);
  assert.deepEqual(projectTypesForCategory("Junior","project-display"),[]);
  assert.deepEqual(projectTypesForCategory("Secondary","project-display"),["Mechanical","Non-mechanical","IT"]);
  assert.deepEqual(projectTypesForCategory("Senior","project-display"),["Mechanical","Non-mechanical","IT"]);
  assert.deepEqual(projectTypesForGrade("3","project-display"),[]);
  assert.deepEqual(projectTypesForGrade("12","project-display"),["Mechanical","Non-mechanical","IT"]);
  const openAllProject={...segment,eligibleClasses:registrationClasses.slice(),categoryRules:fixedCategoryRules(["Open to All"])};
  assert.equal(validateRegistrationSelection(openAllProject,[{grade:"3",category:"Open to All"}],""),null);
  for(const projectType of ["Mechanical","Non-mechanical","IT"])
    assert.equal(validateRegistrationSelection(openAllProject,[{grade:"12",category:"Open to All"}],projectType),null);
  assert.equal(validateRegistrationSelection(openAllProject,[{grade:"University",category:"Open to All"}],"IT"),null);
  for(const projectType of ["Mechanical","Non-mechanical","IT"])
    assert.equal(validateRegistrationSelection(segment,[{grade:"9",category:"Secondary"},{grade:"10",category:"Secondary"}],projectType),null);
  assert.equal(validateRegistrationSelection(segment,[{grade:"3",category:"Primary"}],""),null);
  assert.equal(validateRegistrationSelection(segment,[{grade:"1",category:"Primary"}],""),"invalid_eligibility");
  assert.equal(validateRegistrationSelection(segment,[{grade:"8",category:"Primary"}],""),"invalid_eligibility");
  assert.equal(validateRegistrationSelection(segment,[{grade:"9",category:"Secondary"}],""),"invalid_project_type");
  assert.equal(validateRegistrationSelection(segment,[{grade:"9",category:"Secondary"}],"Art"),"invalid_project_type");
  assert.equal(validateRegistrationSelection(segment,[{grade:"3",category:"Primary"}],"IT"),"invalid_project_type");
  assert.equal(validateRegistrationSelection(segment,[{grade:"9",category:"Secondary"},{grade:"11",category:"Senior"}],"IT"),"invalid_eligibility");
});
test("database migration mirrors the fixed club ranges and guards new rows",()=>{
  const sql=readFileSync("supabase/migrations/202612240002_club_registration_rules.sql","utf8");
  for(const [category,grades] of Object.entries(classRanges).filter(([name])=>name!=="Open to All"))
    assert.ok(sql.includes(`when p_grade in (${grades.map(grade=>`'${grade}'`).join(",")}) then '${category}'`));
  assert.match(sql,/after insert on public\.festival_registrations deferrable initially deferred/);
  assert.match(sql,/grant execute on function public\.register_festival_roster\(text,text,text,uuid,text,jsonb\) to service_role/);
  assert.match(sql,/grant execute on function public\.transcribe_festival_registration_club_rules[\s\S]*to authenticated/);
  assert.doesNotMatch(sql,/grant (insert|update|delete) on public\.festival_registrations to anon/i);
});
test("Open to All database migration validates explicit class membership and preserves role grants",()=>{
  const sql=readFileSync("supabase/migrations/202612270001_open_to_all_registration_category.sql","utf8");
  assert.match(sql,/club_registration_category_allowed/);
  assert.match(sql,/p_category<>'Open to All' or p_grade not in \('1','2'\)/);
  assert.match(sql,/register_festival_roster_before_club_rules/);
  assert.match(sql,/grant execute on function public\.register_festival_roster\(text,text,text,uuid,text,jsonb\) to service_role/);
  assert.match(sql,/grant execute on function public\.transcribe_festival_registration_club_rules[\s\S]*to authenticated/);
  assert.doesNotMatch(sql,/update public\.festival_registrations\s+set category/i);
});
