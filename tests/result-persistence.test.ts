import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {parseResultLines} from "../src/lib/result-lines";

test("numbered and plain member lines round-trip with order, punctuation and duplicates",()=>{
  const members=["A. Khan, Jr.","আরিফ","M. Rahman","M. Rahman"];
  assert.deepEqual(parseResultLines("1. A. Khan, Jr.\n2) আরিফ\n• M. Rahman\nM. Rahman"),members);
  assert.deepEqual(parseResultLines(members.join("\n")),members);
});

test("the parent CMS save has no result table mutation or result-form dependency",()=>{
  const source=readFileSync("src/app/admin/actions.ts","utf8");
  assert.doesNotMatch(source,/from\(["']festival_results["']\)|values\.results_json/);
});

import {publicationError} from "../src/lib/result-lines";
test("published results support medals, projects, teams, and historical exceptions",()=>{
  const individual={position:"Champion",awards:[],recipient:"Participant",project:"",team:false,members:[],missing:false,linked:false,projectRequired:false,category:"Senior",categories:["Senior"],across:false};
  assert.equal(publicationError(individual),"");
  for(const members of [["One"],["A","B","C","D"]]){
    assert.equal(publicationError({...individual,position:"Gold",team:true,recipient:"",project:"Project",members,awards:["Best IT","Best Mechanical"]}),"");
  }
  assert.equal(publicationError({...individual,position:"",awards:["Best IT"],across:true,category:""}),"");
  assert.ok(publicationError({...individual,position:""}));
  assert.equal(publicationError({...individual,team:true,missing:true}),"");
  assert.ok(publicationError({...individual,team:true,missing:true,linked:true}));
  assert.ok(publicationError({...individual,category:"Unknown"}));
});
