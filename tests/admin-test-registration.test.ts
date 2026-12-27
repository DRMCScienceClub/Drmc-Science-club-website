import assert from "node:assert/strict";
import test from "node:test";
import {testRegistrationSchema,validateTestRoster,duplicateTestRegistrationSchema} from "../src/lib/test-registration";
import {fixedCategoryRules} from "../src/lib/segment-registration";
import {initialFilters,matching,printableRows} from "../src/app/admin/participants/model";
const categories=fixedCategoryRules(["Primary","Senior","Open to All"]);
const settings={registrationMode:"individual",eligibleClasses:[...new Set(categories.flatMap(c=>c.classes))],categoryRules:categories};
const member={name:"Synthetic Student",institution:"Synthetic School",grade:"3" as const,category:"Primary" as const,email:"admin@gmail.com",phone:"01999999999"};
const entry={request:"92000000-0000-4000-8000-000000000001",festival:"92000000-0000-4000-8000-000000000002",segment:"quiz",team:"",projectType:"",members:[member]};
test("dummy contacts are ordinary validated fields, and test flag cannot come from input",()=>{
 const parsed=testRegistrationSchema.parse({...entry,is_test:true});assert.ok(!('is_test' in parsed));
 assert.equal(validateTestRoster(settings,parsed),null);
 for(const grade of ["3","12","University"]){const input=testRegistrationSchema.parse({...entry,members:[{...member,grade,category:"Open to All"}]});assert.equal(validateTestRoster(settings,input),null);}
 for(const grade of ["1","2","13"])assert.equal(testRegistrationSchema.safeParse({...entry,members:[{...member,grade}]}).success,false);
 for(const name of [""," "])assert.equal(testRegistrationSchema.safeParse({...entry,members:[{...member,name}]}).success,false);
 assert.ok(validateTestRoster(settings,{...entry,members:[{...member,phone:""}]}));
 assert.equal(testRegistrationSchema.safeParse({...entry,members:[{...member,email:"invalid"}]}).success,false);
});
test("team size, duplicate identity, institution, category and project rules are preserved",()=>{
 const teamSettings={...settings,registrationMode:"team",minMembers:2,maxMembers:3,allowMixedClasses:true};
 const team={...entry,team:"Synthetic Team",members:[member,{...member,name:"Second Student",institution:"Another School"}]};
 assert.equal(validateTestRoster(teamSettings,team),null);
 assert.ok(validateTestRoster({...teamSettings,sameInstitution:true},team));
 assert.ok(validateTestRoster(teamSettings,{...team,members:[member]}));
 assert.ok(validateTestRoster(teamSettings,{...team,members:Array.from({length:4},(_,i)=>({...member,name:`Student ${i}`}))}));
 assert.ok(validateTestRoster(teamSettings,{...team,members:[member,{...member,name:" SYNTHETIC  STUDENT "}]}));
 assert.ok(validateTestRoster(settings,{...entry,members:[{...member,category:"Senior"}]}));
 const project={...settings,registrationKind:"project-display"};
 assert.ok(validateTestRoster(project,{...entry,projectType:"IT"}));
 assert.equal(validateTestRoster(project,{...entry,projectType:"IT",members:[{...member,grade:"12",category:"Senior"}]}),null);
});
test("saved TEST records appear by default while operational printouts still exclude them",()=>{
 const base={...member,number:"PC03S00000001",id:"real",usesCategories:true,festivalId:entry.festival,festival:"Synthetic Festival",segment:"quiz",event:"Quiz",team:"",status:"registered",person:null,created:"2026-12-27",session:"",venue:""};
 const rows=[base,{...base,id:"test",number:"PC03S00000002",isTest:true}];
 assert.deepEqual(matching(rows,initialFilters).map(r=>r.id),["real","test"]);
 assert.deepEqual(matching(rows,{...initialFilters,recordType:"real"}).map(r=>r.id),["real"]);
 assert.deepEqual(printableRows(matching(rows,initialFilters)).map(r=>r.id),["real"]);
 assert.equal(printableRows(rows,true).length,2);
 assert.equal(matching(rows,{...initialFilters,recordType:"all"}).length,2);
 assert.deepEqual(matching(rows,{...initialFilters,recordType:"test"}).map(r=>r.id),["test"]);
});

test("test duplication requires a valid source, bounded integer copies and retry ID",()=>{
 const valid={id:entry.festival,copies:20,request:entry.request};
 for(const copies of [1,20,50,100])assert.equal(duplicateTestRegistrationSchema.safeParse({...valid,copies}).success,true);
 for(const copies of [0,-1,101,1.5,NaN,"20",undefined])assert.equal(duplicateTestRegistrationSchema.safeParse({...valid,copies}).success,false);
 assert.equal(duplicateTestRegistrationSchema.safeParse({...valid,id:"admin@gmail.com"}).success,false);
 assert.equal(duplicateTestRegistrationSchema.safeParse({...valid,request:""}).success,false);
});
