import assert from "node:assert/strict";
import test from "node:test";
import {fixedCategoryRules,segmentDestinationState} from "../src/lib/segment-registration";
import {groupResultsByCategory,publishedSegmentResults} from "../src/lib/festival-results";
import type {FestivalSegment,FestivalResult} from "../src/types/content";

const segment:FestivalSegment={slug:"physics",title:"Physics Olympiad",category:"Olympiad",registrationMode:"individual",eligibleClasses:["9","10"],categoryRules:fixedCategoryRules(["Secondary"])};
const registration={status:"open" as const,label:"Register",note:"",opensAt:"2026-12-05T00:00:00Z",closesAt:"2026-12-07T00:00:00Z"};
const before=Date.parse("2026-12-04T00:00:00Z");
const during=Date.parse("2026-12-06T00:00:00Z");
const after=Date.parse("2026-12-08T00:00:00Z");

test("segment destination separates open, upcoming, closed and incomplete states",()=>{
  assert.equal(segmentDestinationState(registration,segment,"ongoing","published",during),"register");
  assert.equal(segmentDestinationState(registration,segment,"upcoming","published",before),"not-open");
  assert.equal(segmentDestinationState(registration,segment,"ongoing","published",after),"results");
  assert.equal(segmentDestinationState({...registration,status:"closed"},segment,"upcoming","published",during),"results");
  assert.equal(segmentDestinationState(registration,{...segment,registrationMode:"closed"},"upcoming","published",during),"results");
  assert.equal(segmentDestinationState(registration,segment,"completed","published",during),"results");
  assert.equal(segmentDestinationState(registration,segment,"ongoing","archived",during),"results");
  assert.equal(segmentDestinationState({...registration,status:"opening-soon"},segment,"upcoming","published",during),"not-open");
  assert.equal(segmentDestinationState(registration,{...segment,eligibleClasses:[]},"ongoing","published",during),"incomplete");
});

test("only published rows for the selected segment are grouped",()=>{
  const rows:FestivalResult[]=[
    {segment:"Physics Olympiad",segmentSlug:"physics",position:"Champion",recipient:"Team A",institution:"School A",category:"Junior",status:"published",resultType:"team"},
    {segment:"Physics Olympiad",segmentSlug:"physics",position:"Champion",recipient:"Team B",institution:"School B",category:"Junior",status:"published",isTie:true},
    {segment:"Physics Olympiad",segmentSlug:"physics",position:"Runner-up",recipient:"Hidden",institution:"School C",status:"draft"},
    {segment:"Chemistry",segmentSlug:"chemistry",position:"Champion",recipient:"Other",institution:"School D",status:"published"},
  ];
  const selected=publishedSegmentResults(rows,segment);
  assert.deepEqual(selected.map(r=>r.recipient),["Team A","Team B"]);
  assert.equal(groupResultsByCategory(selected).get("Junior")?.length,2);
  assert.deepEqual(publishedSegmentResults([],segment),[]);
});
