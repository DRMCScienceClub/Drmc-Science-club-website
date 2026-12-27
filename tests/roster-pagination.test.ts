import assert from "node:assert/strict";
import test from "node:test";
import {paginateMeasuredRows,blankRowsForSpace} from "../src/lib/roster-pagination";

test("first page fills its measured capacity beyond twelve rows",()=>{
 const rows=Array.from({length:72},(_,i)=>i+1);
 const pages=paginateMeasuredRows(rows,rows.map(()=>10),190,250);
 assert.deepEqual(pages.map(page=>page.length),[19,25,25,3]);
 assert.deepEqual(pages.flat(),rows);
 assert.equal(pages[0].at(-1),19);
});
test("wrapped team rows use their full height without splits, skips or duplicates",()=>{
 const rows=Array.from({length:50},(_,i)=>i+1);
 const heights=rows.map(i=>i%3===0?28:10);
 const pages=paginateMeasuredRows(rows,heights,190,250);
 assert.deepEqual(pages.flat(),rows);
 assert.equal(new Set(pages.flat()).size,rows.length);
 for(const [index,page] of pages.entries()){
   const used=page.reduce((sum,row)=>sum+heights[row-1],0);
   assert.ok(used<=(index===0?190:250));
   const next=pages[index+1]?.[0];
   if(next)assert.ok(used+heights[next-1]>(index===0?190:250),"a new page begins only when the next complete row cannot fit");
 }
});
test("short and exact-fit lists do not create extra pages",()=>{
 for(const count of [0,1,12,13,19]){
  const rows=Array.from({length:count},(_,i)=>i);
  assert.equal(paginateMeasuredRows(rows,rows.map(()=>10),190,250).length,1);
 }
 assert.deepEqual(paginateMeasuredRows([1,2,3],[10,10,10],20,20),[[1,2],[3]]);
});

test("short-list blank rows never overflow after wrapped entries",()=>{
 assert.equal(blankRowsForSpace(1,[10],190,10),11);
 assert.equal(blankRowsForSpace(5,[30,30,30,30,30],190,10),4);
 assert.equal(blankRowsForSpace(5,[40,40,40,40],160,10),0);
 assert.equal(blankRowsForSpace(20,[10,10],190,10),0);
});
