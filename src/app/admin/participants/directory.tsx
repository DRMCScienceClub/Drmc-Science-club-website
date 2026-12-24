"use client";

import { Checkbox } from "@/components/ui/checkbox";
import {useMemo,useState} from "react";
import {createPortal} from "react-dom";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {Select} from "@/components/ui/select";
import {BrandedSheet} from "../registration-sheets/sheet";
import {PrintButton} from "../registration-sheets/preview/print-button";
import type {FestivalChoice} from "../registration-sheets/options";
import {registrationClasses} from "@/lib/segment-registration";
import {counts,initialFilters,matching,printRows,sheetPages,type Participant} from "./model";
import {deleteParticipant} from "./actions";

const perPage=25;
const control="rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:opacity-50";
export function Directory({rows,festivals,canDelete}:{rows:Participant[];festivals:FestivalChoice[];canDelete:boolean}) {
  const router=useRouter();
  const [deleted,setDeleted]=useState(new Set<string>());
  const [deleting,setDeleting]=useState<string|null>(null);
  const [notice,setNotice]=useState("");
  const [filters,setFilters]=useState(initialFilters);
  const [page,setPage]=useState(1);
  const [ids,setIds]=useState(new Set<string>());
  const [preview,setPreview]=useState<{pages:{entries:Participant[];start:number;total:number}[];timestamp:string;reference:string}|null>(null);
  const activeRows=useMemo(()=>rows.filter(r=>!deleted.has(r.id)),[rows,deleted]);
  const matches=useMemo(()=>matching(activeRows,filters),[activeRows,filters]);
  const totals=counts(matches);
  const selected=printRows(matches,ids);
  const visible=matches.slice((page-1)*perPage,page*perPage);
  const totalPages=Math.max(1,Math.ceil(matches.length/perPage));
  function change(key:keyof typeof filters,value:string) {
    setFilters({...filters,[key]:value,...(key==="festivalId"?{segment:"",category:""}:key==="segment"?{category:""}:{})});
    setPage(1);
  }
  function select(id:string) {
    const next=new Set(ids);
    if(next.has(id)) next.delete(id); else next.add(id);
    setIds(next);
  }
  async function remove(row:Participant) {
    if(!canDelete || deleting || !window.confirm(`Delete ${row.name} (${row.number})? This removes this registration and its attendance record. Other team members remain registered.`))return;
    setDeleting(row.id);setNotice("");
    try{
      const result=await deleteParticipant(row.id);
      setNotice(result.message);
      if(result.removed){setDeleted(current=>new Set(current).add(row.id));setIds(current=>{const next=new Set(current);next.delete(row.id);return next});setPage(1);router.refresh()}
    }catch{setNotice("Could not delete this participant. Please retry.")}
    finally{setDeleting(null)}
  }
  function open(entries:Participant[]) {
    let serial=1;
    const pages=sheetPages(entries).map(group=>{
      const start=serial;
      serial+=group.length;
      return {entries:group,start,total:entries.length};
    });
    setPreview({pages,reference:crypto.randomUUID().slice(0,8).toUpperCase(),
      timestamp:new Date().toLocaleString("en-GB",{timeZone:"Asia/Dhaka",dateStyle:"short",timeStyle:"short"})});
  }
  if(preview) {
    return createPortal(<main className="participant-preview sheet-preview fixed inset-0 z-[1000] overflow-auto bg-slate-100">
      <div className="sheet-toolbar mx-auto max-w-3xl space-y-2 p-4"><button className={control} onClick={()=>setPreview(null)}>Back to participants</button>
        <p>A4 portrait · 100% scale · Browser headers and footers off</p><PrintButton/></div>
      {preview.pages.map(({entries,start,total},i)=>{
        const first=entries[0];
        const sameFestival=preview.pages.every(p=>p.entries.every(r=>r.festivalId===first.festivalId));
        const sameEvent=preview.pages.every(p=>p.entries.every(r=>r.festivalId===first.festivalId&&r.segment===first.segment));
        const categories=new Set(preview.pages.flatMap(p=>p.entries.map(r=>r.category).filter(Boolean)));
        return <BrandedSheet key={i} entries={entries.map(r=>({id:r.number,name:r.name,team:r.team,institution:r.institution,grade:r.grade??"Not recorded",category:r.category,festival:r.festival,event:r.event}))} page={i+1} options={{...first,festival:sameFestival?first.festival:"Festival participant lists",event:sameEvent?first.event:"Selected events",category:categories.size===1?first.category:"See rows",showCategory:entries.some(r=>r.usesCategories)&&categories.size>1,start,pages:preview.pages.length,rows:entries.length,timestamp:preview.timestamp,reference:preview.reference,total}}/>;
      })}
    </main>,document.body);
  }
  const scoped=activeRows.filter(r=>!filters.festivalId || r.festivalId===filters.festivalId);
  const options=(items:Participant[],key:"festivalId"|"segment",label:"festival"|"event")=>
    [...new Map(items.filter(r=>r[key]).map(r=>[r[key],r[label]])).entries()].sort((a,b)=>a[1].localeCompare(b[1]));
  function dropdown(key:keyof typeof filters,label:string,items:string[][]) {
    return <label>{label}<Select value={filters[key]} onChange={e=>change(key,e.target.value)}>{items.map(([v,l])=><option key={v} value={v}>{l}</option>)}</Select></label>;
  }
  return <section className="space-y-5"><h1 className="text-3xl font-bold">Participants</h1>
    <Link className="inline-block font-bold underline" href="/admin/participants/operations">Enter handwritten registration</Link>
    <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
      <label>Search<input className={control+" block w-full"} placeholder="Name, registration no., institution or team" value={filters.search} onChange={e=>change("search",e.target.value)}/></label>
      {dropdown("festivalId","Festival",[["","All festivals"],...options(activeRows,"festivalId","festival")])}
      {dropdown("segment","Segment",[["","All segments"],...options(scoped,"segment","event")])}
      {dropdown("grade","Class",[["","All classes"],...[...new Set([...registrationClasses,...activeRows.map(row=>row.grade).filter((grade):grade is string=>!!grade)])].filter(c=>scoped.some(row=>(!filters.segment||row.segment===filters.segment)&&row.grade===c)).map(v=>[v,v==="University"?v:`Class ${v}`])])}
      {dropdown("category","Category",[["","All categories"],...[...new Set(festivals.filter(f=>!filters.festivalId||f.id===filters.festivalId).flatMap(f=>f.segments.filter(s=>!filters.segment||s.slug===filters.segment).flatMap(s=>s.categoryRules.map(c=>c.name))))].sort().map(v=>[v,v])])}
      {dropdown("status","Registration status",[["registered","Registered"],["","Include cancelled"],["cancelled","Cancelled only"]])}
      {dropdown("sort","Sort by",[["name","Participant name"],["institution","Institution"],["newest","Newest first"]])}
    </div>
    <p aria-live="polite">{matches.length} segment registrations · {totals.people} identified unique participants{totals.unlinked>0 && ` (+ ${totals.unlinked} legacy entries without a linked identity)`} · {totals.teams} teams</p>
    {notice&&<p role="status" className="rounded-xl border border-surface-border p-3">{notice}</p>}
    <div className="flex flex-wrap gap-2"><button className={control} disabled={!selected.length} onClick={()=>open(selected)}>Preview selected ({selected.length})</button>
      <button className={control} disabled={!matches.length} onClick={()=>open(matches)}>Preview all filtered ({matches.length})</button></div>
    {visible.length ? <div className="overflow-x-auto [scrollbar-gutter:stable]"><table className="w-full text-left text-sm"><thead><tr>{["Select","Participant / No.","Institution / Team","Festival / Segment","Class","Category","Status",...(canDelete?["Remove"]:[])].map(h=><th className="p-2" key={h}>{h === "Select" ? <label className="inline-flex min-h-11 items-center gap-2"><Checkbox aria-label="Select all visible participants" checked={visible.length > 0 && visible.every(row => ids.has(row.id))} indeterminate={visible.some(row => ids.has(row.id)) && !visible.every(row => ids.has(row.id))} onChange={event => { const next = new Set(ids); visible.forEach(row => event.target.checked ? next.add(row.id) : next.delete(row.id)); setIds(next); }} /><span className="sr-only">Select all visible</span></label> : h}</th>)}</tr></thead><tbody>{visible.map(r=><tr className="border-t border-slate-200" key={r.id}>
      <td className="p-2"><label className="inline-flex min-h-11 min-w-11 items-center justify-center"><Checkbox checked={ids.has(r.id)} aria-label={"Select "+r.name+" "+r.id} onChange={()=>select(r.id)}/></label></td>
      <td className="p-2">{r.name}<small className="block">{r.number}</small></td><td>{r.institution}<small className="block">{r.team}</small></td>
      <td>{r.festival}<small className="block">{r.event}</small></td><td>{r.grade??"Not recorded"}</td><td>{r.usesCategories?r.category||"Not recorded":"—"}</td><td>{r.status}{r.status==="registered"&&r.verification&&<small className="block">Email: {r.verification.replaceAll("_"," ")}</small>}<Link className="block underline" href={`/admin/participants/operations?id=${r.id}`}>Attendance: {r.attendance}</Link></td>{canDelete&&<td><button type="button" aria-label={`Delete ${r.name}, registration ${r.number}`} className="min-h-11 min-w-11 rounded-lg border border-red-500 px-3 py-2 font-bold text-red-600 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:opacity-50" disabled={!!deleting} onClick={()=>remove(r)}>{deleting===r.id?"Deleting…":"Delete"}</button></td>}
    </tr>)}</tbody></table></div>:<p>No registrations match these filters.</p>}
    <div className="flex items-center gap-3"><button className={control} disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button>
      Page {page} of {totalPages}<button className={control} disabled={page===totalPages} onClick={()=>setPage(page+1)}>Next</button></div>
  </section>;
}
