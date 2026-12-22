"use client";

import { Checkbox } from "@/components/ui/checkbox";

import { Select } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { assignSegmentSlugs } from "@/lib/cms/segment-slugs";
import { registrationRules, registrationClasses, registrationCategories, type CategoryRule } from "@/lib/segment-registration";

type Segment = {
  resultCategories?:string; requiresProject?:boolean;
  registrationMode?: string; minMembers?: number; maxMembers?: number; sameInstitution?: boolean;
  eligibleClasses?:string[]; categoryRules?:CategoryRule[]; allowMixedClasses?:boolean;
  slug: string;
  title: string;
  category: string;
  summary: string;
  instructions: string;
  eligibility: string;
  teamSize: string;
  fee: string;
};

type ScheduleItem = {
  time: string;
  title: string;
  description: string;
  venue: string;
  segmentSlug: string;
};

type ScheduleDay = {
  date: string;
  label: string;
  items: ScheduleItem[];
};

function arrayFrom(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function TextInput({ value, onChange, label, type = "text", placeholder, className = "" }: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  type?: "text" | "date";
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={`block text-xs font-extrabold text-navy-900 ${className}`}>{label}
      {type === "date" ? <DatePicker value={value} onValueChange={onChange} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold" /> : <input type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold" />}
    </label>
  );
}

function EmptyRows({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm font-semibold text-slate-500">{children}</div>;
}

function FieldShell({ title, description, count, children, addLabel, onAdd, errors }: {
  title: string;
  description: string;
  count: number;
  children: React.ReactNode;
  addLabel: string;
  onAdd: () => void;
  errors?: string[];
}) {
  return (
    <section className="md:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="font-display text-lg font-extrabold text-navy-950">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{description}</p></div>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-slate-600 shadow-sm">{count} {count === 1 ? "entry" : "entries"}</span>
      </div>
      <div className="mt-4 space-y-4">{children}</div>
      <button type="button" onClick={onAdd} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-science-700 px-4 text-sm font-extrabold text-white hover:bg-science-800"><span className="text-lg leading-none">+</span>{addLabel}</button>
      {errors?.map((message) => <p key={message} className="mt-2 text-xs font-bold text-red-700">{message}</p>)}
    </section>
  );
}

export function FestivalSegmentsField({ initialValue, errors }: { initialValue: string; errors?: string[] }) {
  const [segments, setSegments] = useState<Segment[]>(() => arrayFrom(initialValue).map((item) => {
    const value = item as Record<string, unknown>;
    return {
      slug: String(value.slug ?? ""), title: String(value.title ?? ""), category: String(value.category ?? ""),
      resultCategories:String(value.resultCategories??""), requiresProject:value.requiresProject===true,
      registrationMode: String(value.registrationMode ?? ""), minMembers: value.minMembers==null?undefined:Number(value.minMembers),
      maxMembers: value.maxMembers==null?undefined:Number(value.maxMembers), sameInstitution: value.sameInstitution === true,
      eligibleClasses:Array.isArray(value.eligibleClasses)?value.eligibleClasses.filter((v):v is string=>typeof v==="string"):[],
      categoryRules:Array.isArray(value.categoryRules)?value.categoryRules as CategoryRule[]:[],allowMixedClasses:value.allowMixedClasses===true,
      summary: String(value.summary ?? ""), instructions: String(value.instructions ?? ""), eligibility: String(value.eligibility ?? ""),
      teamSize: String(value.teamSize ?? ""), fee: String(value.fee ?? ""),
    };
  }));
  const update = (index: number, changes: Partial<Segment>) => setSegments((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item));
  const updateEligible = (index:number, segment:Segment, classes:string[]) => update(index,{
    eligibleClasses:classes,
    categoryRules:(segment.categoryRules??[]).map(rule=>({...rule,classes:rule.classes.filter(c=>classes.includes(c))})),
  });
  const serialized = JSON.stringify(assignSegmentSlugs(segments), null, 2);

  return (
    <FieldShell title="Festival segments" description="Add competitions, olympiads, exhibitions, workshops, and other programme segments." count={segments.length} addLabel="Add segment" onAdd={() => setSegments((current) => [...current, { slug: "", title: "", category: "", summary: "", instructions: "", eligibility: "", teamSize: "", fee: "" }])} errors={errors}>
      <textarea name="segments_json" value={serialized} readOnly hidden />
      {segments.map((segment, index) => (
        <article key={index} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3"><p className="text-xs font-extrabold uppercase tracking-[0.12em] text-science-700">Segment {index + 1}</p><button type="button" onClick={() => setSegments((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-extrabold text-red-700 hover:bg-red-50"><Icon name="close" className="size-3.5" /> Remove</button></div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <TextInput label="Title" value={segment.title} onChange={(value) => update(index, { title: value })} className="lg:col-span-2" />
            <TextInput label="Programme category (display)" value={segment.category} onChange={(value) => update(index, { category: value })} />
            <TextInput label="Additional historical result categories (comma separated)" value={segment.resultCategories??""} onChange={value=>update(index,{resultCategories:value})}/>
            <label className="checkbox-choice"><Checkbox checked={!!segment.requiresProject} onChange={e=>update(index,{requiresProject:e.target.checked})}/> Require project title for results</label>
            {segment.registrationMode!=="closed" && !registrationRules(segment) && <p className="sm:col-span-2 text-sm font-bold">Online registration needs setup. Choose a registration mode below and save the festival.</p>}
            <label>Registration mode<Select value={segment.registrationMode ?? ""} onChange={e=>update(index,{registrationMode:e.target.value})}>
              <option value="">Not configured</option><option value="closed">Closed</option><option value="individual">Individual</option><option value="team">Team</option>
            </Select></label>
            {segment.registrationMode==="team" && <>
              {(["minMembers","maxMembers"] as const).map(key=><label key={key}>{key==="minMembers"?"Minimum":"Maximum"} members (including leader)
                <input className="block w-full rounded-lg border p-2" type="number" required min={key==="minMembers"?1:segment.minMembers??1} max={100} value={segment[key]??""} onChange={e=>update(index,{[key]:e.target.value===""?undefined:Number(e.target.value)})}/></label>)}
              <label className="checkbox-choice"><Checkbox checked={!!segment.sameInstitution} onChange={e=>update(index,{sameInstitution:e.target.checked})}/> Require one institution for all members</label>
              <label className="checkbox-choice"><Checkbox checked={!!segment.allowMixedClasses} onChange={e=>update(index,{allowMixedClasses:e.target.checked})}/> Allow team members from different classes or categories</label>
            </>}
            <fieldset className="sm:col-span-2 lg:col-span-3 rounded-xl border p-3"><legend className="font-bold">Eligible classes</legend><div className="mb-3 flex flex-wrap gap-2"><button type="button" className="rounded-lg border px-3 py-1.5 text-xs font-bold" onClick={()=>updateEligible(index,segment,[...registrationClasses])}>Select all classes</button><button type="button" className="rounded-lg border px-3 py-1.5 text-xs font-bold" onClick={()=>updateEligible(index,segment,[])}>Clear classes</button></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{registrationClasses.map(c=><label key={c} className="checkbox-choice text-xs font-semibold"><Checkbox checked={segment.eligibleClasses?.includes(c)??false} onChange={e=>updateEligible(index,segment,e.target.checked?[...(segment.eligibleClasses??[]),c]:(segment.eligibleClasses??[]).filter(v=>v!==c))}/>{c==="University"?c:`Class ${c}`}</label>)}</div></fieldset>
            <fieldset className="sm:col-span-2 lg:col-span-3 rounded-xl border p-3"><legend className="font-bold">Registration categories (optional)</legend><p className="mb-2 text-xs">Select each category and the eligible classes that belong to it. A class may be in multiple categories.</p>{registrationCategories.map(name=>{
              const rule=segment.categoryRules?.find(r=>r.name===name);
              return <div key={name} className="mb-3 rounded-xl border border-surface-border bg-white p-3"><label className="checkbox-choice w-full font-semibold"><Checkbox checked={!!rule} onChange={e=>update(index,{categoryRules:e.target.checked?[...(segment.categoryRules??[]),{name,classes:[]}]:segment.categoryRules?.filter(r=>r.name!==name)})}/> {name}</label>{rule && <><div className="mt-2 flex gap-2"><button type="button" className="rounded-lg border px-2 py-1 text-xs font-bold" onClick={()=>update(index,{categoryRules:segment.categoryRules?.map(r=>r.name===name?{...r,classes:[...(segment.eligibleClasses??[])]}:r)})}>Select all {name} classes</button><button type="button" className="rounded-lg border px-2 py-1 text-xs font-bold" onClick={()=>update(index,{categoryRules:segment.categoryRules?.map(r=>r.name===name?{...r,classes:[]}:r)})}>Clear {name}</button></div><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{(segment.eligibleClasses??[]).map(c=><label key={c} className="checkbox-choice text-xs"><Checkbox checked={rule.classes.includes(c)} onChange={e=>update(index,{categoryRules:segment.categoryRules?.map(r=>r.name===name?{...r,classes:e.target.checked?[...r.classes,c]:r.classes.filter(v=>v!==c)}:r)})}/>{c==="University"?c:`Class ${c}`}</label>)}</div></>}</div>;
            })}</fieldset>
            <TextInput label="Eligibility" value={segment.eligibility} onChange={(value) => update(index, { eligibility: value })} />
            <TextInput label="Team size" value={segment.teamSize} onChange={(value) => update(index, { teamSize: value })} />
            <TextInput label="Fee" value={segment.fee} onChange={(value) => update(index, { fee: value })} />
            <label className="block text-xs font-extrabold text-navy-900 sm:col-span-2 lg:col-span-3">Short description<textarea value={segment.summary} onChange={(event) => update(index, { summary: event.target.value })} rows={2} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold leading-6" /><span className="mt-1 block font-normal text-slate-500">Only one line appears on the segment card. The full text appears before registration.</span></label>
            <label className="block text-xs font-extrabold text-navy-900 sm:col-span-2 lg:col-span-3">Registration information and rules<textarea value={segment.instructions} onChange={(event) => update(index, { instructions: event.target.value })} rows={7} maxLength={20000} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold leading-6" /><span className="mt-1 block font-normal text-slate-500">Shown in full on the information step before the form. Separate paragraphs with a blank line. Optional for historical segments.</span></label>
          </div>
        </article>
      ))}
      {!segments.length && <EmptyRows>No festival segments added yet.</EmptyRows>}
    </FieldShell>
  );
}

export function FestivalScheduleField({ initialValue, errors }: { initialValue: string; errors?: string[] }) {
  const [days, setDays] = useState<ScheduleDay[]>(() => arrayFrom(initialValue).map((item) => {
    const value = item as Record<string, unknown>;
    return {
      date: String(value.date ?? ""),
      label: String(value.label ?? ""),
      items: Array.isArray(value.items) ? value.items.map((entry) => {
        const row = entry as Record<string, unknown>;
        return { time: String(row.time ?? ""), title: String(row.title ?? ""), description: String(row.description ?? ""), venue: String(row.venue ?? ""), segmentSlug: String(row.segmentSlug ?? "") };
      }) : [],
    };
  }));
  const updateDay = (dayIndex: number, changes: Partial<ScheduleDay>) => setDays((current) => current.map((day, index) => index === dayIndex ? { ...day, ...changes } : day));
  const updateItem = (dayIndex: number, itemIndex: number, changes: Partial<ScheduleItem>) => setDays((current) => current.map((day, index) => index === dayIndex ? { ...day, items: day.items.map((item, rowIndex) => rowIndex === itemIndex ? { ...item, ...changes } : item) } : day));
  const serialized = JSON.stringify(days, null, 2);

  return (
    <FieldShell title="Schedule builder" description="Create one or more programme days, then edit their timetable in table rows." count={days.reduce((total, day) => total + day.items.length, 0)} addLabel="Add schedule day" onAdd={() => setDays((current) => [...current, { date: "", label: `Day ${current.length + 1}`, items: [] }])} errors={errors}>
      <textarea name="schedule_json" value={serialized} readOnly hidden />
      {days.map((day, dayIndex) => (
        <article key={dayIndex} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 bg-slate-50 p-4">
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <TextInput label="Date" type="date" value={day.date} onChange={(value) => updateDay(dayIndex, { date: value })} />
              <TextInput label="Day label" value={day.label} onChange={(value) => updateDay(dayIndex, { label: value })} placeholder={`Day ${dayIndex + 1}`} />
            </div>
            <button type="button" onClick={() => setDays((current) => current.filter((_, index) => index !== dayIndex))} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-extrabold text-red-700 hover:bg-red-50"><Icon name="close" className="size-3.5" /> Remove day</button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-[940px] w-full border-collapse text-left">
              <thead><tr className="border-b border-slate-200 bg-white text-[0.65rem] uppercase tracking-[0.1em] text-slate-500"><th className="px-3 py-3">Time</th><th className="px-3 py-3">Programme item</th><th className="px-3 py-3">Venue</th><th className="px-3 py-3">Segment slug</th><th className="px-3 py-3">Description</th><th className="w-12 px-2"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{day.items.map((item, itemIndex) => (
                <tr key={itemIndex} className="border-b border-slate-100 align-top last:border-0">
                  {(["time", "title", "venue", "segmentSlug", "description"] as const).map((key) => <td key={key} className="p-2"><input value={item[key]} onChange={(event) => updateItem(dayIndex, itemIndex, { [key]: event.target.value })} className={`min-h-10 w-full rounded-lg border border-slate-300 px-2.5 text-sm font-semibold ${key === "description" ? "min-w-56" : "min-w-32"}`} /></td>)}
                  <td className="p-2"><button type="button" title="Remove schedule row" onClick={() => updateDay(dayIndex, { items: day.items.filter((_, index) => index !== itemIndex) })} className="grid size-10 place-items-center rounded-lg text-red-700 hover:bg-red-50"><Icon name="close" className="size-4" /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {!day.items.length && <div className="px-4 py-6 text-center text-sm font-semibold text-slate-500">No rows in this day yet.</div>}
          <div className="border-t border-slate-200 p-3"><button type="button" onClick={() => updateDay(dayIndex, { items: [...day.items, { time: "", title: "", description: "", venue: "", segmentSlug: "" }] })} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-navy-950 px-3 text-xs font-extrabold text-white">+ Add timetable row</button></div>
        </article>
      ))}
      {!days.length && <EmptyRows>No schedule days added yet. Add a day to create the timetable.</EmptyRows>}
    </FieldShell>
  );
}
