"use client";
import { useState } from "react";
import { Select } from "@/components/ui/select";
import type { FestivalChoice } from "./options";
export function Configuration({festivals}: {festivals: FestivalChoice[]}) {
  const [festivalId, setFestival] = useState(festivals[0].id);
  const festival = festivals.find(f => f.id === festivalId)!;
  const [slug, setSlug] = useState("");
  const event = festival.segments.find(s => s.slug === slug) ?? festival.segments[0];
  const input = "block mt-1 w-full rounded-lg border border-slate-300 px-3 py-2";
  return <form action="/admin/registration-sheets/preview" className="mt-6 grid max-w-3xl gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
    <label>Festival<Select name="festival" value={festival.id} onChange={e => {setFestival(e.target.value);setSlug("");}}>{festivals.map(f => <option key={f.id} value={f.id}>{f.title}</option>)}</Select></label>
    {event ? <><label>Event / segment<Select name="segment" value={event.slug} onChange={e => setSlug(e.target.value)}>{festival.segments.map(s => <option key={s.slug} value={s.slug}>{s.title}</option>)}</Select></label>
    <label>Category<input key={festival.id+event.slug} name="category" defaultValue={event.category.slice(0,80)} maxLength={80} className={input}/></label>
    <label>Date / session<input key={festival.id} name="session" defaultValue={festival.session.slice(0,80)} maxLength={80} className={input}/></label>
    <label>Venue<input key={festival.id} name="venue" defaultValue={festival.venue.slice(0,100)} maxLength={100} className={input}/></label>
    {([["pages","Pages",1,20],["rows","Rows per page",36,36],["start","Starting serial",1,999999]] as const).map(([name,label,value,max]) => <label key={name}>{label}<input className={input} name={name} type="number" required min={1} max={max} defaultValue={value}/></label>)}
    <button className="rounded-lg bg-navy-950 px-4 py-3 font-bold text-white">Preview sheets</button></> : <p>Add a segment to this festival to print its sheets.</p>}
  </form>;
}
