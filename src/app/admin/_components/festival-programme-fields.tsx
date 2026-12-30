"use client";

import { Checkbox } from "@/components/ui/checkbox";

import { Select } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { assignSegmentSlugs } from "@/lib/cms/segment-slugs";
import { registrationRules, registrationCategories, classRanges, fixedCategoryRules, offeredCategories, type CategoryRule } from "@/lib/segment-registration";
import { dhakaLocalInput } from "@/lib/dhaka-time";
import { resolveLegacySchedule, type ScheduleDay, type ScheduleItem, type ScheduleSegment } from "@/lib/festival-schedule";
import { festivalScheduleDates } from "@/lib/festival-schedule-dates";
import { displayScheduleTime } from "@/lib/schedule-time-display";
import { TimeInput } from "@/components/ui/time-input";

type Segment = {
  id?: string;
  spotEnabled?: boolean; spotFee?: number; spotMode?: "individual" | "team";
  resultCategories?:string; requiresProject?:boolean; freeOlympiad?:boolean; olympiadPublished?:boolean; olympiadHeading?:string; olympiadSection?:boolean; olympiadEvents?:{name:string;description:string;groups:string[];enabled:boolean}[];
  registrationKind?: "standard"|"project-display";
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
type EditorSegment=Segment&{editorKey:number;saved:boolean};

const DEFAULT_OLYMPIADS = [
  {name:"Math Olympiad",groups:["Primary","Junior","Secondary","Senior"]},
  {name:"Junior Science Olympiad",groups:["Primary","Junior","Secondary"]},
  {name:"Biology Olympiad",groups:["Secondary","Senior"]},
  {name:"Chemistry Olympiad",groups:["Secondary","Senior"]},
  {name:"Physics Olympiad",groups:["Secondary","Senior"]},
  {name:"Astronomy & Astrophysics Olympiad",groups:["Secondary","Senior"]},
  {name:"IQ Test",groups:["Junior","Secondary","Senior"]},
  {name:"Sci-Fi Crossword Matching",groups:["Junior","Secondary","Senior"]},
];
const OLYMPIAD_GROUPS=["Primary","Junior","Secondary","Senior"];
function isOlympiadsTitle(title:string) { return title.trim().toLocaleLowerCase()==="olympiads"; }
function defaultOlympiadEvents() { return DEFAULT_OLYMPIADS.map(event=>({name:event.name,description:"",groups:[...event.groups],enabled:true})); }

function OlympiadOptionsFields({segment,update}:{segment:EditorSegment;update:(changes:Partial<Segment>)=>void}) {
  const [openEvent,setOpenEvent]=useState<number|null>(null);
  const events=segment.olympiadEvents??[];
  const changeEvent=(index:number,changes:Partial<NonNullable<Segment["olympiadEvents"]>[number]>)=>
    update({olympiadEvents:events.map((event,i)=>i===index?{...event,...changes}:event)});
  return <section className="sm:col-span-2 min-w-0 rounded-xl border border-surface-border p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="font-bold">Olympiad choices</h3><p className="mt-1 text-xs text-slate-600">One registration can include several eligible events in this segment.</p></div>
      <button type="button" onClick={()=>{update({olympiadEvents:[...events,{name:"",description:"",groups:[],enabled:true}]});setOpenEvent(events.length);}} className="min-h-10 rounded-lg bg-science-700 px-3 text-sm font-bold text-white">+ Add Olympiad</button>
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <TextInput label="Public heading" value={segment.olympiadHeading??segment.title} onChange={value=>update({olympiadHeading:value})}/>
      <label className="checkbox-choice"><Checkbox checked={segment.olympiadPublished===true} onChange={e=>update({olympiadPublished:e.currentTarget.checked})}/> Show this segment publicly</label>
    </div>
    <div className="mt-4 space-y-3">{events.map((event,index)=><div key={index} className="min-w-0 rounded-lg border border-surface-border p-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <button type="button" aria-expanded={openEvent===index} onClick={()=>setOpenEvent(current=>current===index?null:index)} className="min-h-10 min-w-0 flex-1 break-words text-left text-sm font-bold focus-visible:outline-2 focus-visible:outline-science-700">{event.name.trim()||`New Olympiad ${index+1}`} · {openEvent===index?"Collapse":"Expand"}</button>
        <label className="checkbox-choice text-xs"><Checkbox checked={event.enabled} onChange={e=>changeEvent(index,{enabled:e.currentTarget.checked})}/> Enabled</label>
        <button type="button" onClick={()=>{if(!window.confirm(`Remove “${event.name||"this Olympiad"}” from the choices? Existing registrations keep their selected event names.`))return;update({olympiadEvents:events.filter((_,i)=>i!==index)});setOpenEvent(null);}} className="min-h-10 rounded-lg px-2 text-xs font-bold text-red-700 hover:bg-red-50">Remove</button>
      </div>
      {openEvent===index&&<div className="mt-3 grid min-w-0 gap-3 border-t border-surface-border pt-3 sm:grid-cols-2">
        <TextInput label="Event name" value={event.name} onChange={value=>changeEvent(index,{name:value})}/>
        <fieldset className="min-w-0"><legend className="text-xs font-extrabold">Eligible groups</legend><div className="mt-1 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-2">{OLYMPIAD_GROUPS.map(group=><label key={group} className="checkbox-choice min-w-0 text-xs"><Checkbox checked={event.groups.includes(group)} onChange={e=>changeEvent(index,{groups:e.currentTarget.checked?[...new Set([...event.groups,group])]:event.groups.filter(name=>name!==group)})}/><span className="min-w-0 break-words">{group}</span></label>)}</div></fieldset>
        <label className="block text-xs font-extrabold sm:col-span-2">Description<textarea value={event.description} onChange={e=>changeEvent(index,{description:e.currentTarget.value})} placeholder="What will participants do in this Olympiad?" className="mt-1 min-h-16 w-full rounded-lg border border-surface-border p-2 text-sm"/></label>
      </div>}
    </div>)}{events.length===0&&<p className="text-sm text-slate-600">No Olympiad choices yet. Add one above.</p>}</div>
  </section>;
}

function arrayFrom(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const segmentExamples: Record<string, string> = { Title: "e.g. Math Olympiad", "Public heading": "e.g. Olympiads", "Event name": "e.g. Opening ceremony", "Day label": "e.g. Day 1", Eligibility: "e.g. Classes 6–8", "Team size": "e.g. 2–4 members", Fee: "e.g. Free", "Venue (optional)": "e.g. College auditorium", "Note (optional)": "e.g. Arrive 15 minutes early" };
function TextInput({ value, onChange, label, type = "text", placeholder, className = "", id }: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  type?: "text" | "date";
  placeholder?: string;
  className?: string;
  id?: string;
}) {
  return (
    <label className={`block text-xs font-extrabold text-navy-900 ${className}`}>{label}
      {type === "date" ? <DatePicker value={value} onValueChange={onChange} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold" /> : <input id={id} data-segment-field={id ? "title" : undefined} type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder ?? segmentExamples[label] ?? `Enter ${label.toLowerCase()}`} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold placeholder:text-slate-500" />}
      <span className="mt-1 block font-normal text-slate-500">{type === "date" ? "Choose the date for this schedule entry." : "Example only; enter the value for this festival."}</span>
    </label>
  );
}

function EmptyRows({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed admin-blue-inner px-4 py-8 text-center text-sm font-semibold text-slate-500">{children}</div>;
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
    <section className="md:col-span-2 min-w-0 rounded-2xl border admin-blue-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="font-display text-lg font-extrabold text-navy-950">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{description}</p></div>
        <span className="rounded-full border border-surface-border bg-slate-50 px-3 py-1 text-xs font-extrabold text-slate-600">{count} {count === 1 ? "entry" : "entries"}</span>
      </div>
      <div className="mt-4 space-y-4">{children}</div>
      <button type="button" onClick={onAdd} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-science-700 px-4 text-sm font-extrabold text-white hover:bg-science-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700"><span className="text-lg leading-none">+</span>{addLabel}</button>
      {errors?.map((message) => <p key={message} className="mt-2 text-xs font-bold text-red-700">{message}</p>)}
    </section>
  );
}

export function FestivalSegmentsField({ initialValue, errors, onChange }: { initialValue: string; errors?: string[]; onChange?: (segments: ScheduleSegment[]) => void }) {
  const nextKey = useRef(arrayFrom(initialValue).length);
  const lastErrors = useRef<string[] | undefined>(undefined);
  const [segments, setSegments] = useState<EditorSegment[]>(() => arrayFrom(initialValue).map((item, index, all) => {
    const value = item as Record<string, unknown>;
    const legacyOlympiads=!all.some(entry=>entry?.olympiadSection===true)
      && all.findIndex(entry=>isOlympiadsTitle(String(entry?.title??"")))===index;
    const olympiadSection=value.olympiadSection===true||legacyOlympiads;
    return {
      editorKey: index, saved: true,
      spotEnabled:value.spotEnabled===true, spotFee:typeof value.spotFee==="number"?value.spotFee:undefined,
      spotMode:value.spotMode==="team"?"team":"individual",
      id: typeof value.id === "string" ? value.id : undefined,
      slug: String(value.slug ?? ""), title: String(value.title ?? ""), category: String(value.category ?? ""),
      resultCategories:String(value.resultCategories??""), requiresProject:value.requiresProject===true, freeOlympiad:value.freeOlympiad===true,
      olympiadPublished:value.olympiadPublished===true||legacyOlympiads, olympiadHeading:String(value.olympiadHeading??value.title??"Olympiads"),
      olympiadSection, olympiadEvents:Array.isArray(value.olympiadEvents)?value.olympiadEvents as Segment["olympiadEvents"]:olympiadSection?defaultOlympiadEvents():undefined,
      registrationKind:value.registrationKind==="project-display"?"project-display":"standard",
      registrationMode: String(value.registrationMode ?? ""), minMembers: value.minMembers==null?undefined:Number(value.minMembers),
      maxMembers: value.maxMembers==null?undefined:Number(value.maxMembers), sameInstitution: value.sameInstitution === true,
      eligibleClasses:Array.isArray(value.eligibleClasses)?value.eligibleClasses.filter((v):v is string=>typeof v==="string"):[],
      categoryRules:Array.isArray(value.categoryRules)?value.categoryRules as CategoryRule[]:[],allowMixedClasses:value.allowMixedClasses===true,
      summary: String(value.summary ?? ""), instructions: String(value.instructions ?? ""), eligibility: String(value.eligibility ?? ""),
      teamSize: String(value.teamSize ?? ""), fee: String(value.fee ?? ""),
    };
  }));
  const [expanded, setExpanded] = useState<number[]>([]);
  const [olympiadsExpanded, setOlympiadsExpanded] = useState(false);
  const [segmentError, setSegmentError] = useState<{ key: number; message: string } | null>(null);
  // Initial records are collapsed; newly added records are expanded below.
  useEffect(() => {
    if (lastErrors.current === errors) return;
    lastErrors.current = errors;
    const message = errors?.find((entry) => /^Segment \d+ \(/.test(entry));
    const match = message?.match(/^Segment (\d+) \(([^)]+)\):/);
    if (!message || !match) return;
    const segment = segments[Number(match[1]) - 1];
    if (!segment) return;
    queueMicrotask(() => {
      if(segment.olympiadSection)setOlympiadsExpanded(true);
      setExpanded((current) => current.includes(segment.editorKey) ? current : [...current, segment.editorKey]);
      setSegmentError({ key: segment.editorKey, message });
      requestAnimationFrame(() => {
        const section = document.getElementById(`segment-fields-${segment.editorKey}`);
        const target = section?.querySelector<HTMLElement>(`[data-segment-field="${match[2]}"]`) ?? section?.querySelector<HTMLElement>("input, select, textarea");
        target?.focus();
      });
    });
  }, [errors, segments]);
  const update = (index: number, changes: Partial<Segment>) => { setSegmentError(null); setSegments((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item)); };
  const moveOrdinary=(index:number,direction:-1|1)=>setSegments(current=>{
    const next=[...current];let target=index+direction;
    while(target>=0&&target<next.length&&next[target].olympiadSection)target+=direction;
    if(target<0||target>=next.length)return current;
    [next[index],next[target]]=[next[target],next[index]];
    return next;
  });
  const serialized = JSON.stringify(assignSegmentSlugs(segments.map(segment=>{
    const { editorKey: _editorKey, saved: _saved, ...data } = segment;
    void _editorKey;
    void _saved;
    const categoryRules=fixedCategoryRules(offeredCategories(segment));
    return {...data,categoryRules,eligibleClasses:[...new Set(categoryRules.flatMap(rule=>rule.classes))]};
  })), null, 2);
  useEffect(() => { onChange?.(JSON.parse(serialized) as ScheduleSegment[]); }, [serialized, onChange]);
  const olympiadIndex=segments.findIndex(segment=>segment.olympiadSection);
  const olympiadSegment=segments[olympiadIndex];
  const ordinarySegments=segments.filter(segment=>!segment.olympiadSection);

  return (
    <>
    <section className="admin-blue-inner mb-5 min-w-0 rounded-xl border p-4 md:col-span-2 sm:p-5" aria-labelledby="festival-olympiads-heading">
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0 flex-1"><h3 id="festival-olympiads-heading" className="font-bold">Olympiads</h3><p className="mt-1 text-sm text-slate-600">One combined registration with a choice of eligible Olympiads. Configure it separately from the other segments.</p></div>
      {olympiadSegment?<button type="button" aria-expanded={olympiadsExpanded} aria-controls="festival-olympiads-fields" onClick={()=>setOlympiadsExpanded(current=>!current)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-surface-border px-4 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700"><Icon name="chevron-down" className={`size-4 ${olympiadsExpanded?"rotate-180":""}`}/>{olympiadsExpanded?"Collapse":"Expand"} Olympiads</button>:<button type="button" className="min-h-11 rounded-lg bg-science-700 px-4 text-sm font-bold text-white" onClick={()=>{const editorKey=nextKey.current++;setSegments(current=>[{editorKey,saved:false,id:crypto.randomUUID(),slug:"olympiads",title:"Olympiads",category:"Olympiad",summary:"Choose one or more eligible Olympiads.",instructions:"",eligibility:"",teamSize:"",fee:"Free",registrationMode:"closed",registrationKind:"standard",olympiadSection:true,olympiadPublished:false,olympiadHeading:"Olympiads",olympiadEvents:defaultOlympiadEvents(),categoryRules:fixedCategoryRules(registrationCategories)},...current]);setOlympiadsExpanded(true);}} >Configure Olympiads</button>}</div>
      {olympiadSegment&&<div id="festival-olympiads-fields" className={olympiadsExpanded?"mt-4 grid min-w-0 gap-4 sm:grid-cols-2":"hidden"}>
        <OlympiadOptionsFields segment={olympiadSegment} update={changes=>update(olympiadIndex,changes)}/>
        <label className="checkbox-choice sm:col-span-2"><Checkbox checked={olympiadSegment.registrationMode==="individual"} onChange={event=>update(olympiadIndex,{registrationMode:event.currentTarget.checked?"individual":"closed"})}/> Open online registration</label>
        <label className="checkbox-choice sm:col-span-2"><Checkbox checked={!!olympiadSegment.spotEnabled} onChange={e=>update(olympiadIndex,{spotEnabled:e.target.checked})}/> Enable free spot registration by QR</label>
        <fieldset className="sm:col-span-2 rounded-xl border border-surface-border p-3"><legend className="font-bold">Offered registration categories</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{registrationCategories.map(name=>{const selected=offeredCategories(olympiadSegment).includes(name);return <label key={name} className="checkbox-choice rounded-xl border border-surface-border p-3"><Checkbox checked={selected} onChange={event=>{const names=event.currentTarget.checked?[...offeredCategories(olympiadSegment),name]:offeredCategories(olympiadSegment).filter(value=>value!==name);const rules=fixedCategoryRules(names);update(olympiadIndex,{categoryRules:rules,eligibleClasses:[...new Set(rules.flatMap(rule=>rule.classes))]});}}/><span><strong>{name}</strong><small className="block font-normal">{classRanges[name].map(value=>value==="University"?value:`Class ${value}`).join(", ")}</small></span></label>})}</div></fieldset>
        <label className="block text-xs font-extrabold sm:col-span-2">Short description<textarea value={olympiadSegment.summary} onChange={event=>update(olympiadIndex,{summary:event.currentTarget.value})} rows={2} className="mt-1.5 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"/></label>
        <label className="block text-xs font-extrabold sm:col-span-2">Registration information and rules<textarea value={olympiadSegment.instructions} onChange={event=>update(olympiadIndex,{instructions:event.currentTarget.value})} rows={5} maxLength={20000} className="mt-1.5 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"/></label>
      </div>}
    </section>
    <FieldShell title="Festival segments" description="Add competitions, exhibitions, workshops, and other programme segments." count={ordinarySegments.length} addLabel="Add segment" onAdd={() => { const editorKey = nextKey.current++; setSegments((current) => [...current, { editorKey, saved: false, id: crypto.randomUUID(), slug: "", title: "", category: "", summary: "", instructions: "", eligibility: "", teamSize: "", fee: "" }]); setExpanded((current) => [...current, editorKey]); }} errors={errors}>
      <textarea name="segments_json" value={serialized} readOnly hidden />
      {ordinarySegments.length > 0 && <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setExpanded(ordinarySegments.map((segment) => segment.editorKey))} className="min-h-11 rounded-lg border border-surface-border bg-white px-4 text-sm font-bold text-navy-900 shadow-sm hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700">Expand all</button>
        <button type="button" onClick={() => setExpanded([])} className="min-h-11 rounded-lg border border-surface-border bg-white px-4 text-sm font-bold text-navy-900 shadow-sm hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700">Collapse all</button>
      </div>}
      {segments.map((segment, index) => {if(segment.olympiadSection)return null;const displayIndex=segments.slice(0,index+1).filter(item=>!item.olympiadSection).length;return (
        <article key={segment.editorKey} className="min-w-0 rounded-xl border admin-blue-inner p-3 shadow-sm sm:p-4">
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <button type="button" aria-expanded={expanded.includes(segment.editorKey)} aria-controls={`segment-fields-${segment.editorKey}`} onClick={() => setExpanded((current) => current.includes(segment.editorKey) ? current.filter((key) => key !== segment.editorKey) : [...current, segment.editorKey])} className="flex min-h-11 min-w-0 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700 sm:w-auto sm:flex-1">
              <Icon name="chevron-down" className={`size-4 shrink-0 text-science-700 ${expanded.includes(segment.editorKey) ? "rotate-180" : ""}`} />
              <span className="min-w-0"><span className="block break-words text-sm font-extrabold text-navy-950">{segment.title.trim() || "Untitled segment"}</span><span className="block text-xs font-bold text-slate-500">Segment {displayIndex} · {expanded.includes(segment.editorKey) ? "Collapse" : "Expand"}</span></span>
            </button>
            <div className="flex flex-wrap justify-end gap-1 sm:shrink-0">
              <button type="button" onClick={() => moveOrdinary(index,-1)} aria-label={`Move segment ${displayIndex} up`} className="min-h-10 rounded-lg px-2 text-xs font-bold text-navy-900 hover:bg-science-50">Up</button>
              <button type="button" onClick={() => moveOrdinary(index,1)} aria-label={`Move segment ${displayIndex} down`} className="min-h-10 rounded-lg px-2 text-xs font-bold text-navy-900 hover:bg-science-50">Down</button>
              <button type="button" onClick={() => { if (segment.saved && !window.confirm(`Remove saved segment “${segment.title || `Segment ${displayIndex}`}”? This change takes effect when you save the festival.`)) return; setSegments((current) => current.filter((item) => item.editorKey !== segment.editorKey)); setExpanded((current) => current.filter((key) => key !== segment.editorKey)); }} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-extrabold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-700"><Icon name="close" className="size-3.5" /> Remove</button>
            </div>
          </div>
          {expanded.includes(segment.editorKey) && <div id={`segment-fields-${segment.editorKey}`} className="mt-4 grid min-w-0 gap-4 border-t border-surface-border pt-4 sm:grid-cols-2">
            {segmentError?.key === segment.editorKey && <p role="alert" className="text-sm font-bold text-red-700 sm:col-span-2">{segmentError.message}</p>}
            <TextInput id={`segment-title-${segment.editorKey}`} label="Title" value={segment.title} onChange={(value) => update(index, { title: value })} />
            <div><TextInput label="Programme category (display)" placeholder="e.g. Olympiad, Exhibition, Display Competition" value={segment.category} onChange={(value) => update(index, { category: value })} /><p className="mt-1 text-xs font-normal text-slate-500">A label shown to visitors; choose one that describes this segment.</p></div>
            <TextInput label="Additional historical result categories (comma separated)" value={segment.resultCategories??""} onChange={value=>update(index,{resultCategories:value})}/>
            <label className="checkbox-choice self-end"><Checkbox checked={!!segment.requiresProject} onChange={e=>update(index,{requiresProject:e.target.checked})}/> Require project title for results</label>
            {segment.registrationMode!=="closed" && !registrationRules(segment) && <p className="sm:col-span-2 text-sm font-bold">Online registration needs setup. Choose a registration mode below and save the festival.</p>}
            <label>Registration mode (online and spot)<Select data-segment-field="registrationMode" value={segment.registrationMode ?? ""} onChange={e=>update(index,{registrationMode:e.target.value,spotMode:e.target.value==="team"?"team":e.target.value==="individual"?"individual":segment.spotMode??"individual"})}>
              <option value="">Not configured</option><option value="closed">Closed</option><option value="individual">Individual</option><option value="team">Team</option>
            </Select></label>
            <label>Event kind<Select value={segment.registrationKind??"standard"} onChange={e=>update(index,{registrationKind:e.target.value as Segment["registrationKind"]})}><option value="standard">Standard event</option><option value="project-display">Project Display</option></Select></label>
            <label className="checkbox-choice sm:col-span-2"><Checkbox checked={!!segment.spotEnabled} onChange={e=>update(index,{spotEnabled:e.target.checked,spotMode:segment.registrationMode==="team"?"team":segment.registrationMode==="individual"?"individual":segment.spotMode??"individual"})}/> Enable volunteer assisted spot registration by QR</label>
            {segment.spotEnabled && <>
              {(!segment.registrationMode || segment.registrationMode==="closed") && <label>Registration mode for this segment<Select value={segment.spotMode??"individual"} onChange={e=>update(index,{spotMode:e.target.value==="team"?"team":"individual"})}><option value="individual">Individual</option><option value="team">Team</option></Select></label>}
              <p className="text-sm sm:col-span-2">Spot registration uses the fee below. Enter a whole amount in BDT.</p>
            </>}
            {(segment.registrationMode==="team" || (segment.spotEnabled && (!segment.registrationMode || segment.registrationMode==="closed") && segment.spotMode==="team")) && <>
              {(["minMembers","maxMembers"] as const).map(key=><label key={key}>{key==="minMembers"?"Minimum":"Maximum"} members (including leader)
                <input data-segment-field={key} className="block w-full rounded-lg border p-2" type="number" required min={key==="minMembers"?1:segment.minMembers??1} max={100} value={segment[key]??""} onChange={e=>update(index,{[key]:e.target.value===""?undefined:Number(e.target.value)})}/></label>)}
              <label className="checkbox-choice"><Checkbox checked={!!segment.sameInstitution} onChange={e=>update(index,{sameInstitution:e.target.checked})}/> Require one institution for all members</label>
              <label className="checkbox-choice"><Checkbox checked={!!segment.allowMixedClasses} onChange={e=>update(index,{allowMixedClasses:e.target.checked})}/> Allow team members from different classes or categories</label>
            </>}
            <fieldset className="sm:col-span-2 rounded-xl border border-surface-border p-3"><legend className="font-bold">Offered registration categories</legend><p className="mb-3 text-xs">Club class ranges are fixed and cannot be edited here. Select the categories this segment offers.</p><div className="grid gap-2 sm:grid-cols-2">{registrationCategories.map(name=>{
              const selected=offeredCategories(segment).includes(name);
              return <label key={name} className="checkbox-choice rounded-xl border border-surface-border p-3"><Checkbox checked={selected} onChange={e=>{const names=e.target.checked?[...offeredCategories(segment),name]:offeredCategories(segment).filter(value=>value!==name);const rules=fixedCategoryRules(names);update(index,{categoryRules:rules,eligibleClasses:[...new Set(rules.flatMap(rule=>rule.classes))]})}}/><span><strong>{name}</strong><small className="block font-normal">{classRanges[name].map(value=>value==="University"?value:`Class ${value}`).join(", ")}</small></span></label>;
            })}</div></fieldset>
            <TextInput label="Eligibility" value={segment.eligibility} onChange={(value) => update(index, { eligibility: value })} />
            <TextInput label="Team size" value={segment.teamSize} onChange={(value) => update(index, { teamSize: value })} />
            <label>Registration fee (BDT)<input type="number" min={0} max={1000000} required={!!segment.spotEnabled} placeholder="0 for free" className="mt-1 block min-h-11 w-full rounded-lg border border-surface-border bg-surface px-3" value={segment.spotFee??(segment.fee.trim()===""?"":/^free$/i.test(segment.fee.trim())?0:/^(?:BDT\s*)?\d+(?:\.0*)?$/i.test(segment.fee.trim())?Number(segment.fee.replace(/^BDT\s*/i,"")):"")} onChange={e=>{const value=e.target.value;update(index,{fee:value===""?"":value==="0"?"Free":value,spotFee:value===""?undefined:Number(value)})}}/></label>
            <label className="block text-xs font-extrabold text-navy-900 sm:col-span-2">Short description<textarea value={segment.summary} onChange={(event) => update(index, { summary: event.target.value })} rows={2} placeholder="Briefly describe this segment…" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold leading-6" /><span className="mt-1 block font-normal text-slate-500">Only one line appears on the segment card. The full text appears before registration.</span></label>
            <label className="block text-xs font-extrabold text-navy-900 sm:col-span-2">Registration information and rules<textarea data-segment-field="instructions" value={segment.instructions} onChange={(event) => update(index, { instructions: event.target.value })} rows={7} placeholder="Explain how to register, eligibility, and event rules…" maxLength={20000} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold leading-6" /><span className="mt-1 block font-normal text-slate-500">Shown in full on the information step before the form. Separate paragraphs with a blank line. Optional for historical segments.</span></label>
          </div>}
        </article>
      )})}
      {!ordinarySegments.length && <EmptyRows>No other festival segments added yet.</EmptyRows>}
    </FieldShell>
    </>
  );
}

function SegmentPicker({ value, segments, onChange }: { value: string; segments: ScheduleSegment[]; onChange: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);
  const selected = segments.find(segment => segment.id === value);
  const matches = segments.filter(segment => segment.id && segment.title.toLowerCase().includes(query.toLowerCase()));
  return <div ref={root} className="relative min-w-0" onKeyDown={event => { if (event.key === "Escape") { setOpen(false); event.stopPropagation(); } }}>
    <label className="block text-xs font-extrabold text-navy-900">Linked segment</label>
    <button type="button" aria-expanded={open} onClick={() => { setQuery(""); setOpen(!open); }} className="mt-1.5 flex min-h-11 w-full items-center justify-between rounded-lg border border-surface-border bg-white px-3 text-left text-sm font-semibold text-navy-950 focus-visible:outline-2 focus-visible:outline-science-700">{selected?.title || (value ? "Missing segment — review" : "Choose a festival segment")} <Icon name="chevron-down" className="size-4" /></button>
    {open && <div className="absolute z-20 mt-1 w-full rounded-xl border border-surface-border bg-white p-2 shadow-card">
      <input type="search" autoFocus aria-label="Search festival segments" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search segments…" className="min-h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm" />
      <div className="mt-1 max-h-52 overflow-y-auto" role="listbox" aria-label="Festival segments">
        <button type="button" role="option" aria-selected={!value} onClick={() => { onChange(""); setOpen(false); }} className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-science-50">Festival-wide item</button>
        {matches.map(segment => <button key={segment.id} type="button" role="option" aria-selected={value === segment.id} onClick={() => { onChange(segment.id!); setOpen(false); }} className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-science-50">{segment.title} <span className="text-xs text-slate-500">({segment.slug})</span></button>)}
        {!matches.length && <p className="p-3 text-sm text-slate-500">No matching segments</p>}
      </div>
    </div>}
  </div>;
}

function scheduleEntryType(item: ScheduleItem) {
  if (item.segmentId || item.segmentSlug) return "segment";
  if (item.title === "Prayer break") return "prayer";
  if (item.title === "Lunch break") return "lunch";
  return "festival";
}

function scheduleTime(value: string | undefined) {
  return value && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) ? value.slice(11, 16) : "";
}

function scheduleTimeLabel(value: string | undefined) {
  const time = scheduleTime(value);
  if (!time) return "";
  const display = displayScheduleTime(time);
  return `${display.text} ${display.meridiem}`;
}


export function FestivalScheduleField({ initialValue, segments, festivalStartsAt = "", festivalEndsAt = "", errors }: { initialValue: string; segments: ScheduleSegment[]; festivalStartsAt?: string; festivalEndsAt?: string; errors?: string[] }) {
  const [days, setDays] = useState<ScheduleDay[]>(() => {
    const saved = resolveLegacySchedule(arrayFrom(initialValue).map((item, dayIndex) => {
    const day = item as Record<string, unknown>;
    return { date: String(day.date ?? ""), label: String(day.label ?? ""), items: Array.isArray(day.items) ? day.items.map((entry, itemIndex) => {
      const row = entry as Record<string, unknown>;
      return { id: String(row.id ?? `existing-${dayIndex}-${itemIndex}`), segmentId: String(row.segmentId ?? ""), segmentSlug: String(row.segmentSlug ?? ""), title: String(row.title ?? ""), description: String(row.description ?? ""), venue: String(row.venue ?? ""), time: String(row.time ?? ""), startAt: row.startAt ? dhakaLocalInput(String(row.startAt)) : "", endAt: row.endAt ? dhakaLocalInput(String(row.endAt)) : "", kind: row.kind === "continuous" ? "continuous" as const : "session" as const };
    }) : [] };
    }), segments);
    if (saved.length) return saved;
    return festivalScheduleDates(festivalStartsAt, festivalEndsAt || festivalStartsAt).map((date, index) => ({ date, label: `Day ${index + 1}`, items: [] }));
  });
  const festivalDates = festivalScheduleDates(festivalStartsAt, festivalEndsAt || festivalStartsAt);
  const missingFestivalDates = festivalDates.filter(date => !days.some(day => day.date === date));
  const [openDays, setOpenDays] = useState<number[]>([]);
  const [openEntries, setOpenEntries] = useState<string[]>([]);
  const toggleDay = (index: number) => setOpenDays(current => current.includes(index) ? current.filter(value => value !== index) : [...current, index]);
  const toggleEntry = (id: string) => setOpenEntries(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  const addDay = () => {
    const date = festivalDates.find(value => !days.some(day => day.date === value)) ?? "";
    setOpenDays(current => [...current, days.length]);
    setDays(current => [...current, { date, label: `Day ${current.length + 1}`, items: [] }]);
  };
  const removeDay = (dayIndex: number) => {
    setDays(current => current.filter((_, index) => index !== dayIndex));
    setOpenDays(current => current.filter(index => index !== dayIndex).map(index => index > dayIndex ? index - 1 : index));
  };
  const updateDay = (dayIndex: number, changes: Partial<ScheduleDay>) => setDays(current => current.map((day, index) => index === dayIndex ? { ...day, ...changes } : day));
  const updateItem = (dayIndex: number, itemIndex: number, changes: Partial<ScheduleItem>) => setDays(current => current.map((day, index) => index === dayIndex ? { ...day, items: day.items.map((item, index) => index === itemIndex ? { ...item, ...changes } : item) } : day));
  const moveItem = (dayIndex: number, itemIndex: number, direction: number) => setDays(current => current.map((day, index) => { if (index !== dayIndex) return day; const items = [...day.items]; [items[itemIndex], items[itemIndex + direction]] = [items[itemIndex + direction], items[itemIndex]]; return { ...day, items }; }));
  return <FieldShell title="Schedule builder" description="Link sessions to segments or add festival-wide events. Times are in Asia/Dhaka; leave both times blank when not announced." count={days.reduce((total, day) => total + day.items.length, 0)} addLabel="Add schedule day" onAdd={addDay} errors={errors}>
    <textarea name="schedule_json" value={JSON.stringify(days)} readOnly hidden />
    {festivalDates.length > 0 && <p className="text-xs font-semibold text-slate-600">Festival dates: {festivalDates[0]}{festivalDates.length > 1 ? ` to ${festivalDates.at(-1)}` : ""}. New schedule days use these dates.</p>}
    {missingFestivalDates.length > 0 && <button type="button" onClick={() => setDays(current => {
      const datesToAdd = festivalDates.filter(date => !current.some(day => day.date === date));
      return [...current, ...datesToAdd.map((date, index) => ({ date, label: `Day ${current.length + index + 1}`, items: [] }))];
    })} className="min-h-11 self-start rounded-lg border border-science-700 px-3 text-sm font-bold text-science-700 hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700">Add {missingFestivalDates.length === 1 ? "missing festival day" : `${missingFestivalDates.length} missing festival days`}</button>}
    {days.map((day, dayIndex) => <article key={dayIndex} className="min-w-0 overflow-visible rounded-xl border admin-blue-inner shadow-sm">
      <button type="button" aria-expanded={openDays.includes(dayIndex)} aria-controls={`schedule-day-${dayIndex}`} onClick={() => toggleDay(dayIndex)} className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700">
        <Icon name="chevron-down" className={`size-4 shrink-0 text-science-700 ${openDays.includes(dayIndex) ? "rotate-180" : ""}`} />
        <span className="min-w-0 flex-1"><strong className="block truncate text-sm text-navy-950">{day.label.trim() || `Day ${dayIndex + 1}`}</strong><span className="block truncate text-xs text-slate-600">{day.date || "Date not set"} · {day.items.length} {day.items.length === 1 ? "event" : "events"}{day.items.length > 0 ? ` · ${day.items.slice(0, 3).map((item, index) => segments.find(segment => segment.id === item.segmentId)?.title || item.title || `Event ${index + 1}`).join(", ")}${day.items.length > 3 ? ` +${day.items.length - 3} more` : ""}` : ""}</span></span>
        {day.items.some(item => item.needsReview) && <span className="shrink-0 text-xs font-bold text-amber-800">Review link</span>}
        <span className="shrink-0 text-xs font-bold text-science-700">{openDays.includes(dayIndex) ? "Minimise" : "Edit day"}</span>
      </button>
      {openDays.includes(dayIndex) && <div id={`schedule-day-${dayIndex}`} className="border-t border-surface-border">
      <div className="grid gap-3 bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <TextInput label="Festival date" type="date" value={day.date} onChange={date => updateDay(dayIndex, { date })} />
        <TextInput label="Day label" value={day.label} onChange={label => updateDay(dayIndex, { label })} />
        <button type="button" onClick={() => removeDay(dayIndex)} className="min-h-11 rounded-lg px-3 text-sm font-bold text-red-700 hover:bg-red-50">Remove day</button>
      </div>
      {festivalDates.length > 0 && day.date && !festivalDates.includes(day.date) && <p role="alert" className="px-4 py-2 text-xs font-semibold text-amber-800">This day is outside the festival dates above. Review it before saving.</p>}
      <div className="space-y-3 p-3 sm:p-4">{day.items.map((item, itemIndex) => {
        const linked = segments.find(segment => segment.id === item.segmentId);
        const entryKey = item.id ?? `${dayIndex}-${itemIndex}`;
        return <div key={entryKey} className="min-w-0 rounded-lg border border-surface-border bg-slate-50">
          <button type="button" aria-expanded={openEntries.includes(entryKey)} aria-controls={`schedule-entry-${entryKey}`} onClick={() => toggleEntry(entryKey)} className="flex min-h-12 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-left hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700">
            <Icon name="chevron-down" className={`size-4 shrink-0 text-science-700 ${openEntries.includes(entryKey) ? "rotate-180" : ""}`} />
            <strong className="min-w-0 flex-1 break-words text-sm text-navy-950">{linked?.title || item.title || `Event ${itemIndex + 1}`}</strong>
            <span className="text-xs text-slate-600">{scheduleTimeLabel(item.startAt) || item.time || "Time to be announced"}{item.venue ? ` · ${item.venue}` : ""}</span>
            {item.needsReview && <span className="text-xs font-bold text-amber-800">Review link</span>}
          </button>
          {openEntries.includes(entryKey) && <div id={`schedule-entry-${entryKey}`} className="border-t border-surface-border p-3 sm:p-4">
          {item.needsReview && <p className="mb-3 rounded-lg border border-amber-400 p-2 text-sm text-amber-800">Legacy slug “{item.segmentSlug}” has no exact match. Select the correct segment or mark this festival-wide.</p>}
          {item.time && !item.startAt && item.time !== "Time to be announced" && <p className="mb-3 text-xs text-slate-600">Existing time label: {item.time}. Add a start and end to replace it with precise Dhaka time.</p>}
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <label className="text-xs font-extrabold text-navy-900">Event type<Select value={item.segmentId ? `segment:${item.segmentId}` : scheduleEntryType(item)} onChange={event => {
              const type = event.target.value;
              const selectedSegment = type.startsWith("segment:") ? segments.find(segment => segment.id === type.slice(8)) : undefined;
              updateItem(dayIndex, itemIndex, selectedSegment
                ? { segmentId: selectedSegment.id, segmentSlug: selectedSegment.slug, title: selectedSegment.title, needsReview: false }
                : type === "segment"
                  ? { segmentId: "", segmentSlug: "__select_segment__", title: "", needsReview: false }
                  : { segmentId: "", segmentSlug: "", title: type === "prayer" ? "Prayer break" : type === "lunch" ? "Lunch break" : "", needsReview: false });
            }}><option value="festival">Festival-wide event</option><option value="segment">Search festival segments…</option>{segments.filter(segment => segment.id && segment.title.trim()).map(segment => <option key={segment.id} value={`segment:${segment.id}`}>{segment.title} · {segment.slug}</option>)}<option value="prayer">Prayer break</option><option value="lunch">Lunch break</option></Select></label>
            {scheduleEntryType(item) === "segment" ? <SegmentPicker value={item.segmentId ?? ""} segments={segments} onChange={id => { const segment = segments.find(value => value.id === id); updateItem(dayIndex, itemIndex, { segmentId: id, segmentSlug: segment?.slug ?? "", needsReview: false, title: segment?.title ?? item.title }); }} /> : scheduleEntryType(item) === "prayer" || scheduleEntryType(item) === "lunch" ? <div className="self-end rounded-lg border border-surface-border bg-white px-3 py-3 text-sm font-semibold text-navy-900">{item.title}</div> : <TextInput label="Event name" value={item.title} onChange={title => updateItem(dayIndex, itemIndex, { title })} />}
            {item.kind !== "continuous" && <>
              <TimeInput label="Start time (optional)" value={item.startAt?.split("T")[1] ?? ""} onChange={value => updateItem(dayIndex, itemIndex, { startAt: value ? `${day.date}T${value}` : "", time: /^\d{2}:\d{2}$/.test(value) ? value : "Time to be announced" })} />
              <TimeInput label="End time (optional)" value={item.endAt?.split("T")[1] ?? ""} onChange={value => updateItem(dayIndex, itemIndex, { endAt: value ? `${day.date}T${value}` : "" })} />
            </>}
            <TextInput label="Venue (optional)" value={item.venue ?? ""} onChange={venue => updateItem(dayIndex, itemIndex, { venue })} />
            <TextInput label="Note (optional)" value={item.description ?? ""} onChange={description => updateItem(dayIndex, itemIndex, { description })} />
          </div>
          <details className="mt-3 rounded-lg border border-surface-border px-3 py-2 text-sm"><summary className="cursor-pointer font-semibold text-science-700">More timing options</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-extrabold text-navy-900">Period type<Select value={item.kind ?? "session"} onChange={event => updateItem(dayIndex, itemIndex, { kind: event.target.value as "session" | "continuous" })}><option value="session">One day</option><option value="continuous">Continuous across days</option></Select></label>
              <span className="self-end text-xs text-slate-600">Use a continuous period only when an event really runs across days.</span>
              {item.kind === "continuous" && <>
                <div className="min-w-0"><label htmlFor={`schedule-${entryKey}-start`} className="text-xs font-extrabold text-navy-900">Starts (Dhaka time)</label><DatePicker id={`schedule-${entryKey}-start`} type="datetime-local" timeFormatToggle={false} value={item.startAt ?? ""} onValueChange={value => updateItem(dayIndex, itemIndex, { startAt: value })} className="mt-1.5 min-h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm" /></div>
                <div className="min-w-0"><label htmlFor={`schedule-${entryKey}-end`} className="text-xs font-extrabold text-navy-900">Ends (Dhaka time)</label><DatePicker id={`schedule-${entryKey}-end`} type="datetime-local" timeFormatToggle={false} value={item.endAt ?? ""} onValueChange={value => updateItem(dayIndex, itemIndex, { endAt: value })} className="mt-1.5 min-h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm" /></div>
              </>}
              {item.time && !scheduleTime(item.startAt) && <p className="text-xs text-slate-600">Saved time label: {item.time}</p>}
            </div>
          </details>
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={itemIndex === 0} onClick={() => moveItem(dayIndex, itemIndex, -1)} className="min-h-10 rounded-lg px-3 text-sm font-bold hover:bg-science-50 disabled:opacity-40">Move up</button><button type="button" disabled={itemIndex === day.items.length - 1} onClick={() => moveItem(dayIndex, itemIndex, 1)} className="min-h-10 rounded-lg px-3 text-sm font-bold hover:bg-science-50 disabled:opacity-40">Move down</button><button type="button" onClick={() => updateDay(dayIndex, { items: day.items.filter((_, index) => index !== itemIndex) })} className="min-h-10 rounded-lg px-3 text-sm font-bold text-red-700 hover:bg-red-50">Remove entry</button></div>
          </div>}
        </div>;
      })}
      {!day.items.length && <p className="text-sm text-slate-500">No entries for this day yet.</p>}
      <button type="button" onClick={() => { const id = crypto.randomUUID(); updateDay(dayIndex, { items: [...day.items, { id, title: "", venue: "", description: "", kind: "session" }] }); setOpenEntries(current => [...current, id]); }} className="min-h-11 rounded-lg bg-navy-950 px-4 text-sm font-bold text-white">+ Add event</button></div>
      </div>}
    </article>)}
    {!days.length && <EmptyRows>No schedule days added yet.</EmptyRows>}
  </FieldShell>;
}
