import assert from "node:assert/strict";
import test from "node:test";
import {participantDeletionPlan,bulkParticipantDeletionSchema} from "../src/lib/participant-deletion";
import type {Participant} from "../src/app/admin/participants/model";

const uuid=(n:number)=>`93000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const row=(n:number,overrides:Partial<Participant>={}):Participant=>({id:uuid(n),number:`PC03S${String(n).padStart(8,"0")}`,grade:"3",usesCategories:true,festivalId:uuid(100),festival:"Synthetic Festival",segment:"quiz",event:"Quiz",category:"Primary",name:`Synthetic ${n}`,institution:"Synthetic School",team:"",status:"registered",person:uuid(n),created:"2026-12-27",session:"",venue:"",...overrides});

test("test-team expansion is exact and deduplicated; real teams keep selected-row semantics",()=>{
 const rows=[row(1,{isTest:true,groupId:uuid(1),team:"Test Team"}),row(2,{isTest:true,groupId:uuid(1),team:"Test Team"}),row(3,{isTest:true}),row(4,{groupId:uuid(4),team:"Real Team"}),row(5,{groupId:uuid(4),team:"Real Team"})];
 const memberOnly=participantDeletionPlan(rows,new Set([uuid(2)]));
 assert.deepEqual(memberOnly.affected.map(r=>r.id),[uuid(1),uuid(2)]);
 assert.equal(memberOnly.extraTeamMembers,1);assert.equal(memberOnly.testCount,2);assert.equal(memberOnly.realCount,0);
 const both=participantDeletionPlan(rows,new Set([uuid(1),uuid(2)]));
 assert.equal(both.affected.length,2);assert.equal(both.extraTeamMembers,0);
 const mixed=participantDeletionPlan(rows,new Set([uuid(2),uuid(4)]));
 assert.deepEqual(mixed.affected.map(r=>r.id),[uuid(1),uuid(2),uuid(4)]);
 assert.equal(mixed.realCount,1);assert.ok(!mixed.affected.some(r=>r.id===uuid(5)));
 assert.deepEqual(participantDeletionPlan(rows,new Set()).affected,[]);
});
test("bulk action requires explicit confirmation, valid IDs and bounded selection",()=>{
 const valid={ids:[uuid(1)],expectedIds:[uuid(1),uuid(2)],confirmed:true};
 assert.equal(bulkParticipantDeletionSchema.safeParse(valid).success,true);
 for(const patch of [{confirmed:false},{ids:[]},{ids:["admin@gmail.com"]},{expectedIds:[]},{ids:Array.from({length:501},(_,i)=>uuid(i+1))},{expectedIds:Array.from({length:1001},(_,i)=>uuid(i+1))}])
   assert.equal(bulkParticipantDeletionSchema.safeParse({...valid,...patch}).success,false);
});
test("filtered bulk selection does not accidentally include unrelated hidden selections",()=>{
 const rows=[row(1,{isTest:true}),row(2,{isTest:true}),row(3)];
 const checked=new Set([uuid(1),uuid(3)]);
 const visible=rows.filter(r=>r.isTest&&checked.has(r.id));
 const plan=participantDeletionPlan(rows,new Set(visible.map(r=>r.id)));
 assert.deepEqual(plan.affected.map(r=>r.id),[uuid(1)]);
});
