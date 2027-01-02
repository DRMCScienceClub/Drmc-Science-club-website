"use client";
import {SegmentScanner} from "./desk/scanner";

import { Checkbox } from "@/components/ui/checkbox";
import {useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {Select} from "@/components/ui/select";
import {BrandedSheet} from "../registration-sheets/sheet";
import {PrintButton} from "../registration-sheets/preview/print-button";
import type {FestivalChoice} from "../registration-sheets/options";
import {registrationClasses} from "@/lib/segment-registration";
import {counts,initialFilters,matching,printRows,printableRows,type Participant} from "./model";
import {deleteTestRegistration} from "./test-actions";
import {TestDuplicateControl} from "./test-duplicate-control";
import {participantDeletionPlan} from "@/lib/participant-deletion";
import {deleteParticipant,deleteParticipants} from "./actions";

const control="rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:opacity-50";
export function Directory({rows,festivals,canDelete,initialRecordType="all",initialFestivalId=""}:{rows:Participant[];festivals:FestivalChoice[];canDelete:boolean;initialRecordType?:string;initialFestivalId?:string}) {
  const router=useRouter();
  const mutationLock=useRef(false);
  const [deleted,setDeleted]=useState(new Set<string>());
  const [deleting,setDeleting]=useState<string|null>(null);
  const [includeTestPrint,setIncludeTestPrint]=useState(false);
  const [notice,setNotice]=useState("");
  const [filters,setFilters]=useState({...initialFilters,recordType:initialRecordType,festivalId:initialFestivalId});
  const [duplicating,setDuplicating]=useState(false);
  const [ids,setIds]=useState(new Set<string>());
  const [preview,setPreview]=useState<{entries:Participant[]}|null>(null);
  const activeRows=useMemo(()=>rows.filter(r=>!deleted.has(r.id)),[rows,deleted]);
  const matches=useMemo(()=>matching(activeRows,filters),[activeRows,filters]);
  const totals=counts(matches.filter(r=>!r.isTest));
  const testCount=matches.filter(r=>r.isTest).length;
  const totalTestCount=activeRows.filter(row=>row.isTest).length;
  const hiddenTestCount=matching(activeRows,{...filters,recordType:"test"}).length;
  const printable=printableRows(matches,includeTestPrint);
  const selected=printRows(printable,ids);
  // Bulk deletion affects only selected rows in the CURRENT filtered view.
  // Whole TEST teams expand explicitly and their extra members are confirmed.
  const visibleSelected=matches.filter(row=>ids.has(row.id));
  const deletePlan=participantDeletionPlan(activeRows,new Set(visibleSelected.map(row=>row.id)));
  const hiddenSelected=activeRows.filter(row=>ids.has(row.id)).length-visibleSelected.length;
  const selectionTooLarge=visibleSelected.length>500||deletePlan.affected.length>1000;
  const mutationBusy=!!deleting||duplicating;
  function applyDeleted(removedIds:string[]){
    const removed=new Set(removedIds);
    setDeleted(current=>new Set([...current,...removed]));
    setIds(current=>new Set([...current].filter(id=>!removed.has(id))));
    router.refresh();
  }
  async function removeSelected(){
    if(mutationLock.current||mutationBusy||!visibleSelected.length||selectionTooLarge||(!canDelete&&deletePlan.realCount>0))return;
    const confirmation=[`Delete ${visibleSelected.length} selected registrations?`,
      `This removes ${deletePlan.affected.length} participant entries: ${deletePlan.testCount} TEST and ${deletePlan.realCount} real.`,
      deletePlan.extraTeamMembers?`${deletePlan.extraTeamMembers} additional TEST teammates are included because test teams are deleted together.`:"",
      hiddenSelected?`${hiddenSelected} selections hidden by filters are not included (except linked TEST teammates described above).`:"",
      "This cannot be undone."].filter(Boolean).join("\n\n");
    if(!window.confirm(confirmation))return;
    mutationLock.current=true;setDeleting("bulk");setNotice("");
    try{
      const result=await deleteParticipants({ids:visibleSelected.map(row=>row.id),expectedIds:deletePlan.affected.map(row=>row.id),confirmed:true});
      setNotice(result.message);
      if(result.removed&&result.deletedIds)applyDeleted(result.deletedIds);
    }catch{setNotice("Could not confirm bulk deletion. Refresh the list before retrying.");}
    finally{mutationLock.current=false;setDeleting(null);}
  }
  function change(key:keyof typeof filters,value:string) {
    setFilters({...filters,[key]:value,...(key==="festivalId"?{segment:"",category:""}:key==="segment"?{category:""}:{})});
  }
  function select(id:string) {
    const next=new Set(ids);
    if(next.has(id)) next.delete(id); else next.add(id);
    setIds(next);
  }
  async function remove(row:Participant) {
    if((!canDelete&&!row.isTest) || mutationBusy || mutationLock.current || !window.confirm(row.isTest ? `Delete this TEST registration and its entire test team? Real registrations will remain untouched.` : `Delete ${row.name} (${row.number})? This removes this registration and its attendance record. Other team members remain registered.`))return;
    mutationLock.current=true;setDeleting(row.id);setNotice("");
    try{
      const result=await (row.isTest?deleteTestRegistration(row.id):deleteParticipant(row.id));
      setNotice(result.message);
      if(result.removed)applyDeleted(participantDeletionPlan(activeRows,new Set([row.id])).affected.map(r=>r.id));
    }catch{setNotice("Could not delete this participant. Please retry.")}
    finally{mutationLock.current=false;setDeleting(null)}
  }
  function open(entries:Participant[]) {
    setPreview({entries});
  }
  if(preview) {
    return createPortal(<main className="participant-preview sheet-preview fixed inset-0 z-[1000] overflow-auto bg-slate-100">
      <div className="sheet-toolbar mx-auto max-w-3xl space-y-2 p-4"><button className={control} onClick={()=>setPreview(null)}>Back to participants</button>
        <p>A4 portrait · 100% scale · Browser headers and footers off</p><PrintButton/></div>
      {(()=>{
        const first=preview.entries[0]!;
        const festivals=new Set(preview.entries.map(row=>row.festival));
        const events=new Set(preview.entries.map(row=>row.event));
        const categories=new Set(preview.entries.map(row=>row.category).filter(Boolean));
        return <BrandedSheet entries={preview.entries.map(row=>({isTest:row.isTest,id:row.number,name:row.name,team:row.team,institution:row.institution,grade:row.grade??"Not recorded",category:row.category,festival:row.festival,event:row.event,selectedOlympiads:row.selectedOlympiads}))} page={1} options={{...first,festival:festivals.size===1?first.festival:"Selected festivals",event:events.size===1?first.event:"Selected segments",category:categories.size===1?[...categories][0]:categories.size?"See entries":"",pages:1,rows:preview.entries.length,start:1,total:preview.entries.length}}/>;
      })()}
    </main>,document.body);
  }
  const scoped=activeRows.filter(r=>!filters.festivalId || r.festivalId===filters.festivalId);
  const options=(items:Participant[],key:"festivalId"|"segment",label:"festival"|"event")=>
    [...new Map(items.filter(r=>r[key]).map(r=>[r[key],r[label]])).entries()].sort((a,b)=>a[1].localeCompare(b[1]));
  function dropdown(key:keyof typeof filters,label:string,items:string[][]) {
    return <label>{label}<Select disabled={mutationBusy} value={filters[key]} onChange={e=>change(key,e.target.value)}>{items.map(([v,l])=><option key={v} value={v}>{l}</option>)}</Select></label>;
  }
  return <section className="space-y-5"><h1 className="text-3xl font-bold">Participants</h1>
    <SegmentScanner/>
    <Link className={control+" inline-block mr-3"} href="/admin/participants/spot">Spot Registration</Link>
    <Link className={control+" inline-block mr-3"} href="/admin/participants/test-registration">Create test registration</Link><Link className="mr-3 inline-block font-bold underline" href="/admin/participants/operations">Enter handwritten registration</Link><Link className="inline-block font-bold underline" href="/admin/participants/campus-ambassadors">Campus Ambassadors</Link>
    <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
      <label>Search<input disabled={mutationBusy} className={control+" block w-full"} placeholder="Name, registration no., institution or team" value={filters.search} onChange={e=>change("search",e.target.value)}/></label>
      {dropdown("festivalId","Festival",[["","All festivals"],...options(activeRows,"festivalId","festival")])}
      {dropdown("segment","Segment",[["","All segments"],...options(scoped,"segment","event")])}
      {dropdown("grade","Class",[["","All classes"],...[...new Set([...registrationClasses,...activeRows.map(row=>row.grade).filter((grade):grade is string=>!!grade)])].filter(c=>scoped.some(row=>(!filters.segment||row.segment===filters.segment)&&row.grade===c)).map(v=>[v,v==="University"?v:`Class ${v}`])])}
      {dropdown("category","Category",[["","All categories"],...[...new Set(festivals.filter(f=>!filters.festivalId||f.id===filters.festivalId).flatMap(f=>f.segments.filter(s=>!filters.segment||s.slug===filters.segment).flatMap(s=>s.categoryRules.map(c=>c.name))))].sort().map(v=>[v,v])])}
      {dropdown("source","Registration source",[["","All sources"],["online","Online"],["spot","Spot Registration"],["paper","Handwritten"],["test","Test"]])}
      {dropdown("status","Registration status",[["registered","Registered"],["","Include cancelled"],["cancelled","Cancelled only"]])}
      {dropdown("recordType","Records",[["real","Real registrations"],["test","TEST registrations only"],["all","Include TEST registrations"]])}
      {dropdown("sort","Sort by",[["name","Participant name"],["institution","Institution"],["newest","Newest first"]])}
    </div>
    <p aria-live="polite">{matches.length-testCount} real segment registrations · {testCount} matching TEST entries · {totals.people} identified unique participants{totals.unlinked>0 && ` (+ ${totals.unlinked} legacy entries without a linked identity)`} · {totals.teams} teams</p>
    {filters.recordType==="real"&&hiddenTestCount>0&&<div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500 p-4"><p>{hiddenTestCount} TEST {hiddenTestCount===1?"entry is":"entries are"} hidden by the Real registrations filter.</p><button type="button" className={control} onClick={()=>change("recordType","test")}>Show TEST registrations</button></div>}
    {totalTestCount>0&&<p className="text-sm text-slate-500">{totalTestCount} TEST entries saved in total. TEST entries are excluded from printing unless you enable them below.</p>}
    {notice&&<p role="status" className="rounded-xl border border-surface-border p-3">{notice}</p>}
    <label className="flex min-h-11 items-center gap-3"><Checkbox checked={includeTestPrint} onChange={e=>setIncludeTestPrint(e.target.checked)}/>Include TEST records in print previews (marked TEST)</label><div className="flex flex-wrap gap-2"><button className={control} disabled={mutationBusy||!selected.length} onClick={()=>open(selected)}>Preview selected ({selected.length})</button>
      <button className={control} disabled={mutationBusy||!printable.length} onClick={()=>open(printable)}>Preview all filtered ({printable.length})</button></div>
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-surface-border p-3">
      <p aria-live="polite" className="text-sm font-semibold">{visibleSelected.length} selected in current filters{hiddenSelected>0?` · ${hiddenSelected} hidden selections excluded`:""}</p>
      <button type="button" disabled={!visibleSelected.length||mutationBusy||selectionTooLarge||(!canDelete&&deletePlan.realCount>0)} onClick={()=>void removeSelected()} className="min-h-11 rounded-lg border border-red-500 px-4 py-2 font-bold text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:opacity-50">{deleting==="bulk"?"Deleting selected…":`Delete selected (${visibleSelected.length})`}</button>
      <button type="button" disabled={!ids.size||mutationBusy} onClick={()=>setIds(new Set())} className={control+" min-h-11"}>Clear selection</button>
      {!canDelete&&deletePlan.realCount>0&&<p className="w-full text-sm">Only superadmins can delete real registrations. Select TEST entries only.</p>}
      {selectionTooLarge&&<p className="w-full text-sm">Select at most 500 registrations, affecting no more than 1,000 participant entries per deletion.</p>}
      {deletePlan.extraTeamMembers>0&&<p className="w-full text-sm">Deleting these selections also removes {deletePlan.extraTeamMembers} linked TEST teammates ({deletePlan.affected.length} entries total).</p>}
    </div>
    {matches.length ? <div className="admin-data-table-scroll" role="region" aria-label="Participant registrations" tabIndex={0}><table className="admin-data-table"><thead><tr>{["Select","Participant / No.","Institution / Team","Festival / Segment","Class","Category","Status",...["Actions"]].map(h=><th scope="col" key={h}>{h === "Select" ? <label className="inline-flex min-h-11 items-center gap-2"><Checkbox disabled={mutationBusy} aria-label="Select all filtered participants" checked={matches.length > 0 && matches.every(row => ids.has(row.id))} indeterminate={matches.some(row => ids.has(row.id)) && !matches.every(row => ids.has(row.id))} onChange={event => { const next = new Set(ids); matches.forEach(row => event.target.checked ? next.add(row.id) : next.delete(row.id)); setIds(next); }} /><span className="sr-only">Select all filtered</span></label> : h}</th>)}</tr></thead><tbody>{matches.map(r=><tr className="border-t border-slate-200" key={r.id}>
      <td className="p-2"><label className="inline-flex min-h-11 min-w-11 items-center justify-center"><Checkbox disabled={mutationBusy} checked={ids.has(r.id)} aria-label={"Select "+r.name+" "+r.id} onChange={()=>select(r.id)}/></label></td>
      <td className="p-2">{r.isTest&&<strong className="mr-2 rounded border border-amber-500 px-2 py-1 text-amber-600">TEST</strong>}{r.name}<small className="block">{r.number}</small>{!!r.selectedOlympiads?.length&&<small className="block">Olympiads: {r.selectedOlympiads.join(", ")}</small>}{r.caReference&&<small className="block">CA reference: {r.caReference}</small>}{r.bkashTransactionId&&<small className="block">bKash transaction ID: {r.bkashTransactionId}</small>}{r.isTest&&<Link className="block min-h-11 content-center font-bold underline" href={`/admin/participants/test-registration/card/${r.id}`}>Preview TEST card</Link>}{r.source==="spot"&&!r.isTest&&<Link className="block min-h-11 content-center font-bold underline" href={`/admin/participants/spot/card/${encodeURIComponent(r.number)}`}>Open spot ID card</Link>}</td><td>{r.institution}<small className="block">{r.team}</small></td>
      <td>{r.festival}<small className="block">{r.event}</small></td><td>{r.grade??"Not recorded"}</td><td>{r.usesCategories?r.category||"Not recorded":"—"}</td><td>{r.status}{r.status==="registered"&&r.verification&&<small className="block">{r.isTest?"TEST ready · no email sent":r.source==="spot"?"Spot · registered":`Email: ${r.verification.replaceAll("_"," ")}`}</small>}<Link className="block underline" href={`/admin/participants/operations?id=${r.id}`}>Attendance: {r.attendance}</Link></td>{<td className="space-y-2 p-2">{r.isTest&&<TestDuplicateControl id={r.id} name={r.team||r.name} disabled={!!deleting||duplicating} onBusyChange={setDuplicating} onCreated={message=>{setNotice(message);setFilters({...initialFilters,recordType:"test",festivalId:r.festivalId,segment:r.segment,sort:"newest"});router.refresh();}}/>}<button type="button" aria-label={`Delete ${r.name}, registration ${r.number}`} className="min-h-11 min-w-11 rounded-lg border border-red-500 px-3 py-2 font-bold text-red-600 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:opacity-50" disabled={mutationBusy||(!canDelete&&!r.isTest)} onClick={()=>remove(r)}>{deleting===r.id?"Deleting…":"Delete"}</button></td>}
    </tr>)}</tbody></table></div>:<p>No registrations match these filters.{totalTestCount>0&&" TEST registrations exist; check the Records and festival filters above."}</p>}
  </section>;
}
