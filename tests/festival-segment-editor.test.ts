import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FestivalSegmentsField } from "../src/app/admin/_components/festival-programme-fields";

test("44 saved segments start collapsed with titles and distinct positions", () => {
  const segments = Array.from({ length: 44 }, (_, index) => ({
    slug: `event-${index + 1}`,
    title: index === 0 ? "" : index < 3 ? "Chess" : `Event ${index + 1}`,
    summary: `Summary ${index + 1}`,
  }));
  const html = renderToStaticMarkup(createElement(FestivalSegmentsField, { initialValue: JSON.stringify(segments) }));
  assert.match(html, /Untitled segment/);
  assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 44);
  assert.equal((html.match(/>Chess</g) ?? []).length, 2);
  assert.match(html, /Segment 44/);
  assert.equal((html.match(/id="segment-fields-/g) ?? []).length, 0);
  assert.match(html, /name="segments_json"/);
  assert.match(html, /Summary 44/);
});

test("Olympiads use the dedicated editor and do not occupy an ordinary segment card",()=>{
  const segments=[
    {id:"1e1257b1-c471-45e2-b1bf-8d29da3ec40a",slug:"olympiads",title:"Olympiads",olympiadSection:true,olympiadEvents:[{name:"Math Olympiad",description:"",groups:["Primary"],enabled:true}],summary:"Choose events"},
    {slug:"robotics",title:"Robotics",summary:"Build a robot"},
  ];
  const html=renderToStaticMarkup(createElement(FestivalSegmentsField,{initialValue:JSON.stringify(segments)}));
  assert.match(html,/id="festival-olympiads-heading"/);
  assert.match(html,/Math Olympiad/);
  assert.match(html,/Segment 1 · Expand/);
  assert.doesNotMatch(html,/Segment 2 · Expand/);
  assert.equal((html.match(/aria-controls="segment-fields-/g)??[]).length,1);
  assert.match(html,/name="segments_json"/);
});

test("a legacy Olympiads title uses the dedicated editor without deleting its segment",()=>{
  const html=renderToStaticMarkup(createElement(FestivalSegmentsField,{initialValue:JSON.stringify([
    {slug:"olympiads",title:"Olympiads",summary:"Existing description"},
    {slug:"robotics",title:"Robotics",summary:"Existing competition"},
  ])}));
  assert.match(html,/id="festival-olympiads-heading"/);
  assert.match(html,/Existing description/);
  assert.match(html,/Segment 1 · Expand/);
  assert.doesNotMatch(html,/Segment 2 · Expand/);
});
