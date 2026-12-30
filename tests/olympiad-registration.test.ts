import assert from "node:assert/strict";
import test from "node:test";
import {createElement} from "react";
import {renderToReadableStream} from "react-dom/server";
import {RegistrationCardContent} from "../src/components/features/registration-card";
import {olympiadSelectionSummary,validateOlympiadSelection,type OlympiadChoice} from "../src/lib/olympiad-registration";

const events:OlympiadChoice[]=[
  {name:"Math Olympiad",groups:["Primary","Junior","Secondary","Senior"],enabled:true},
  {name:"Junior Science Olympiad",groups:["Primary","Junior","Secondary"],enabled:true},
  {name:"Biology Olympiad",groups:["Secondary","Senior"],enabled:true},
  {name:"Closed event",groups:["Junior"],enabled:false},
];
test("one selection can contain several eligible Olympiads",()=>assert.equal(validateOlympiadSelection(events,["Math Olympiad","Junior Science Olympiad"],"Junior"),null));
test("ineligible or disabled event is rejected",()=>{assert.ok(validateOlympiadSelection(events,["Biology Olympiad"],"Primary"));assert.ok(validateOlympiadSelection(events,["Closed event"],"Junior"));});
test("empty and duplicate selections are rejected",()=>{assert.ok(validateOlympiadSelection(events,[],"Junior"));assert.ok(validateOlympiadSelection(events,["Math Olympiad","Math Olympiad"],"Junior"));});
test("combined free selections keep one reference payload and show free total",()=>{const summary=olympiadSelectionSummary(["Math Olympiad","Biology Olympiad"]);assert.deepEqual(summary.selected,["Math Olympiad","Biology Olympiad"]);assert.equal(summary.totalLabel,"Total: Free");});
test("registration card shows all selected Olympiads under one reference",async()=>{const stream=await renderToReadableStream(createElement(RegistrationCardContent,{card:{festival:"Festival",segment:"Olympiads",number:"SC09S00000017",team:"",status:"Confirmed",selectedOlympiads:["Math Olympiad","Biology Olympiad"],members:[{name:"Student Example",institution:"DRMC",grade:"9",category:"Secondary"}]}}));const html=await new Response(stream).text();assert.match(html,/SC09S00000017/);assert.match(html,/Math Olympiad/);assert.match(html,/Biology Olympiad/);});
