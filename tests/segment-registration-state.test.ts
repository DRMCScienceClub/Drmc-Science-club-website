import assert from "node:assert/strict";
import test from "node:test";
import {fixedCategoryRules,festivalPhaseForSave,segmentDestinationState} from "../src/lib/segment-registration";
import {dhakaIsoOrNull,dhakaLocalInput,parseDhakaDateTime} from "../src/lib/dhaka-time";
import type {FestivalRegistration,FestivalSegment} from "../src/types/content";

const now=Date.parse("2026-12-06T06:00:00Z"); // 12:00 in Dhaka
const festival:FestivalRegistration={status:"open",label:"Register",note:""};
const segment:FestivalSegment={slug:"science",title:"Science Olympiad",category:"Olympiad",
  registrationMode:"individual",eligibleClasses:["6","7","8"],categoryRules:fixedCategoryRules(["Junior"])};
const state=(registration:FestivalRegistration=festival,settings:FestivalSegment=segment,phase="upcoming")=>
  segmentDestinationState(registration,settings,phase,"published",now);

test("a new published festival can open registration without event dates",()=>{
  assert.equal(festivalPhaseForSave(undefined),"upcoming");
  assert.equal(festivalPhaseForSave("completed"),"completed");
  assert.equal(state(),"register");
  assert.equal(state({...festival,opensAt:undefined,closesAt:undefined}),"register");
});

test("reopening an active festival restores registration regardless of saved results",()=>{
  assert.equal(state({...festival,status:"closed"}),"results");
  assert.equal(state({...festival,status:"open"}),"register");
});

test("future opening and expired closing use the Dhaka clock",()=>{
  assert.equal(state({...festival,opensAt:"2026-12-06T12:01"}),"not-open");
  assert.equal(state({...festival,closesAt:"2026-12-06T11:59"}),"results");
  assert.equal(state({...festival,closesAt:"2026-12-06T12:01"}),"register");
});

test("only explicit completion or closure goes to results",()=>{
  assert.equal(state(festival,segment,"completed"),"results");
  assert.equal(state(festival,{...segment,registrationMode:"closed"}),"results");
  assert.equal(state({...festival,status:"opening-soon"}),"not-open");
  assert.equal(state({...festival,status:"not-required"}),"unavailable");
  assert.equal(state({...festival,closesAt:"invalid"}),"unavailable");
  assert.equal(state({...festival,opensAt:"2026-12-07T12:00",closesAt:"2026-12-06T12:00"}),"unavailable");
  assert.equal(state(festival,{...segment,registrationMode:""}),"incomplete");
});

test("festival window applies unless a segment explicitly closes",()=>{
  const window={...festival,opensAt:"2026-12-06T11:00",closesAt:"2026-12-06T13:00"};
  assert.equal(state(window,segment),"register");
  assert.equal(state(window,{...segment,registrationMode:"closed"}),"results");
  assert.equal(state({...window,status:"closed"},segment),"results");
});

test("admin local values round-trip in Asia/Dhaka",()=>{
  assert.equal(dhakaIsoOrNull("2026-12-06T12:00"),"2026-12-06T06:00:00.000Z");
  assert.equal(dhakaLocalInput("2026-12-06T06:00:00.000Z"),"2026-12-06T12:00");
  assert.equal(parseDhakaDateTime("2026-02-30T12:00"),undefined);
});
