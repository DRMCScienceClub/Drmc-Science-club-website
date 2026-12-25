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

type Segment = {
  id?: string;
  resultCategories?:string; requiresProject?:boolean;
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

function arrayFrom(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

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
      {type === "date" ? <DatePicker value={value} onValueChange={onChange} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold" /> : <input id={id} data-segment-field={id ? "title" : undefined} type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold" />}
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

export function FestivalSegmentsField({ initialValue, errors, onChange }: { initialValue: string; errors?: string[]; onChange?: (segments: ScheduleSegment[]) => void }) {
  type EditorSegment = Segment & { editorKey: number; saved: boolean };
  const nextKey = useRef(arrayFrom(initialValue).length);
  const lastErrors = useRef<string[] | undefined>(undefined);
  const [segments, setSegments] = useState<EditorSegment[]>(() => arrayFrom(initialValue).map((item, index) => {
    const value = item as Record<string, unknown>;
    return {
      editorKey: index, saved: true,
      id: typeof value.id === "string" ? value.id : undefined,
      slug: String(value.slug ?? ""), title: String(value.title ?? ""), category: String(value.category ?? ""),
      resultCategories:String(value.resultCategories??""), requiresProject:value.requiresProject===true,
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
  const serialized = JSON.stringify(assignSegmentSlugs(segments.map(segment=>{
    const { editorKey: _editorKey, saved: _saved, ...data } = segment;
    void _editorKey;
    void _saved;
    const categoryRules=fixedCategoryRules(offeredCategories(segment));
    return {...data,categoryRules,eligibleClasses:categoryRules.flatMap(rule=>rule.classes)};
  })), null, 2);
  useEffect(() => { onChange?.(JSON.parse(serialized) as ScheduleSegment[]); }, [serialized, onChange]);

  return (
    <FieldShell title="Festival segments" description="Add competitions, olympiads, exhibitions, workshops, and other programme segments." count={segments.length} addLabel="Add segment" onAdd={() => { const editorKey = nextKey.current++; setSegments((current) => [...current, { editorKey, saved: false, id: crypto.randomUUID(), slug: "", title: "", category: "", summary: "", instructions: "", eligibility: "", teamSize: "", fee: "" }]); setExpanded((current) => [...current, editorKey]); }} errors={errors}>
      <textarea name="segments_json" value={serialized} readOnly hidden />
      {segments.length > 0 && <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setExpanded(segments.map((segment) => segment.editorKey))} className="min-h-11 rounded-lg border border-surface-border px-3 text-sm font-bold text-navy-900 hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700">Expand all</button>
        <button type="button" onClick={() => setExpanded([])} className="min-h-11 rounded-lg border border-surface-border px-3 text-sm font-bold text-navy-900 hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700">Collapse all</button>
      </div>}
      {segments.map((segment, index) => (
        <article key={segment.editorKey} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            <button type="button" aria-expanded={expanded.includes(segment.editorKey)} aria-controls={`segment-fields-${segment.editorKey}`} onClick={() => setExpanded((current) => current.includes(segment.editorKey) ? current.filter((key) => key !== segment.editorKey) : [...current, segment.editorKey])} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 text-left hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-700">
              <Icon name="chevron-down" className={`size-4 shrink-0 text-science-700 ${expanded.includes(segment.editorKey) ? "rotate-180" : ""}`} />
              <span className="min-w-0"><span className="block break-words text-sm font-extrabold text-navy-950">{segment.title.trim() || "Untitled segment"}</span><span className="block text-xs font-bold text-slate-500">Segment {index + 1} · {expanded.includes(segment.editorKey) ? "Collapse" : "Expand"}</span></span>
            </button>
            <div className="flex flex-wrap gap-1">
              <button type="button" disabled={index === 0} onClick={() => setSegments((current) => { const next = [...current]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} aria-label={`Move segment ${index + 1} up`} className="min-h-10 rounded-lg px-2 text-xs font-bold text-navy-900 hover:bg-science-50 disabled:opacity-40">Up</button>
              <button type="button" disabled={index === segments.length - 1} onClick={() => setSegments((current) => { const next = [...current]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; return next; })} aria-label={`Move segment ${index + 1} down`} className="min-h-10 rounded-lg px-2 text-xs font-bold text-navy-900 hover:bg-science-50 disabled:opacity-40">Down</button>
              <button type="button" onClick={() => { if (segment.saved && !window.confirm(`Remove saved segment “${segment.title || `Segment ${index + 1}`}”? This change takes effect when you save the festival.`)) return; setSegments((current) => current.filter((item) => item.editorKey !== segment.editorKey)); setExpanded((current) => current.filter((key) => key !== segment.editorKey)); }} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-extrabold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"><Icon name="close" className="size-3.5" /> Remove</button>
            </div>
          </div>
          {expanded.includes(segment.editorKey) && <div id={`segment-fields-${segment.editorKey}`} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {segmentError?.key === segment.editorKey && <p role="alert" className="text-sm font-bold text-red-700 sm:col-span-2 lg:col-span-3">{segmentError.message}</p>}
            <TextInput id={`segment-title-${segment.editorKey}`} label="Title" value={segment.title} onChange={(value) => update(index, { title: value })} className="lg:col-span-2" />
            <TextInput label="Programme category (display)" value={segment.category} onChange={(value) => update(index, { category: value })} />
            <TextInput label="Additional historical result categories (comma separated)" value={segment.resultCategories??""} onChange={value=>update(index,{resultCategories:value})}/>
            <label className="checkbox-choice"><Checkbox checked={!!segment.requiresProject} onChange={e=>update(index,{requiresProject:e.target.checked})}/> Require project title for results</label>
            {segment.registrationMode!=="closed" && !registrationRules(segment) && <p className="sm:col-span-2 text-sm font-bold">Online registration needs setup. Choose a registration mode below and save the festival.</p>}
            <label>Registration mode<Select data-segment-field="registrationMode" value={segment.registrationMode ?? ""} onChange={e=>update(index,{registrationMode:e.target.value})}>
              <option value="">Not configured</option><option value="closed">Closed</option><option value="individual">Individual</option><option value="team">Team</option>
            </Select></label>
            <label>Event kind<Select value={segment.registrationKind??"standard"} onChange={e=>update(index,{registrationKind:e.target.value as Segment["registrationKind"]})}><option value="standard">Standard event</option><option value="project-display">Project Display</option></Select></label>
            {segment.registrationMode==="team" && <>
              {(["minMembers","maxMembers"] as const).map(key=><label key={key}>{key==="minMembers"?"Minimum":"Maximum"} members (including leader)
                <input data-segment-field={key} className="block w-full rounded-lg border p-2" type="number" required min={key==="minMembers"?1:segment.minMembers??1} max={100} value={segment[key]??""} onChange={e=>update(index,{[key]:e.target.value===""?undefined:Number(e.target.value)})}/></label>)}
              <label className="checkbox-choice"><Checkbox checked={!!segment.sameInstitution} onChange={e=>update(index,{sameInstitution:e.target.checked})}/> Require one institution for all members</label>
              <label className="checkbox-choice"><Checkbox checked={!!segment.allowMixedClasses} onChange={e=>update(index,{allowMixedClasses:e.target.checked})}/> Allow team members from different classes or categories</label>
            </>}
            <fieldset className="sm:col-span-2 lg:col-span-3 rounded-xl border border-surface-border p-3"><legend className="font-bold">Offered registration categories</legend><p className="mb-3 text-xs">Club class ranges are fixed and cannot be edited here. Select the categories this segment offers.</p><div className="grid gap-2 sm:grid-cols-2">{registrationCategories.map(name=>{
              const selected=offeredCategories(segment).includes(name);
              return <label key={name} className="checkbox-choice rounded-xl border border-surface-border p-3"><Checkbox checked={selected} onChange={e=>{const names=e.target.checked?[...offeredCategories(segment),name]:offeredCategories(segment).filter(value=>value!==name);const rules=fixedCategoryRules(names);update(index,{categoryRules:rules,eligibleClasses:rules.flatMap(rule=>rule.classes)})}}/><span><strong>{name}</strong><small className="block font-normal">{classRanges[name].map(value=>value==="University"?value:`Class ${value}`).join(", ")}</small></span></label>;
            })}</div></fieldset>
            <TextInput label="Eligibility" value={segment.eligibility} onChange={(value) => update(index, { eligibility: value })} />
            <TextInput label="Team size" value={segment.teamSize} onChange={(value) => update(index, { teamSize: value })} />
            <TextInput label="Fee" value={segment.fee} onChange={(value) => update(index, { fee: value })} />
            <label className="block text-xs font-extrabold text-navy-900 sm:col-span-2 lg:col-span-3">Short description<textarea value={segment.summary} onChange={(event) => update(index, { summary: event.target.value })} rows={2} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold leading-6" /><span className="mt-1 block font-normal text-slate-500">Only one line appears on the segment card. The full text appears before registration.</span></label>
            <label className="block text-xs font-extrabold text-navy-900 sm:col-span-2 lg:col-span-3">Registration information and rules<textarea data-segment-field="instructions" value={segment.instructions} onChange={(event) => update(index, { instructions: event.target.value })} rows={7} maxLength={20000} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold leading-6" /><span className="mt-1 block font-normal text-slate-500">Shown in full on the information step before the form. Separate paragraphs with a blank line. Optional for historical segments.</span></label>
          </div>}
        </article>
      ))}
      {!segments.length && <EmptyRows>No festival segments added yet.</EmptyRows>}
    </FieldShell>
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
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-1.5 flex min-h-11 w-full items-center justify-between rounded-lg border border-surface-border bg-white px-3 text-left text-sm font-semibold text-navy-950 focus-visible:outline-2 focus-visible:outline-science-700">{selected?.title || (value ? "Missing segment — review" : "Festival-wide item")} <Icon name="chevron-down" className="size-4" /></button>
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

export function FestivalScheduleField({ initialValue, segments, errors }: { initialValue: string; segments: ScheduleSegment[]; errors?: string[] }) {
  const [days, setDays] = useState<ScheduleDay[]>(() => resolveLegacySchedule(arrayFrom(initialValue).map((item, dayIndex) => {
    const day = item as Record<string, unknown>;
    return { date: String(day.date ?? ""), label: String(day.label ?? ""), items: Array.isArray(day.items) ? day.items.map((entry, itemIndex) => {
      const row = entry as Record<string, unknown>;
      return { id: String(row.id ?? `existing-${dayIndex}-${itemIndex}`), segmentId: String(row.segmentId ?? ""), segmentSlug: String(row.segmentSlug ?? ""), title: String(row.title ?? ""), description: String(row.description ?? ""), venue: String(row.venue ?? ""), time: String(row.time ?? ""), startAt: row.startAt ? dhakaLocalInput(String(row.startAt)) : "", endAt: row.endAt ? dhakaLocalInput(String(row.endAt)) : "", kind: row.kind === "continuous" ? "continuous" as const : "session" as const };
    }) : [] };
  }), segments));
  const updateDay = (dayIndex: number, changes: Partial<ScheduleDay>) => setDays(current => current.map((day, index) => index === dayIndex ? { ...day, ...changes } : day));
  const updateItem = (dayIndex: number, itemIndex: number, changes: Partial<ScheduleItem>) => setDays(current => current.map((day, index) => index === dayIndex ? { ...day, items: day.items.map((item, index) => index === itemIndex ? { ...item, ...changes } : item) } : day));
  const moveItem = (dayIndex: number, itemIndex: number, direction: number) => setDays(current => current.map((day, index) => { if (index !== dayIndex) return day; const items = [...day.items]; [items[itemIndex], items[itemIndex + direction]] = [items[itemIndex + direction], items[itemIndex]]; return { ...day, items }; }));
  return <FieldShell title="Schedule builder" description="Link sessions to segments or add festival-wide events. Times are in Asia/Dhaka; leave both times blank when not announced." count={days.reduce((total, day) => total + day.items.length, 0)} addLabel="Add schedule day" onAdd={() => setDays(current => [...current, { date: "", label: `Day ${current.length + 1}`, items: [] }])} errors={errors}>
    <textarea name="schedule_json" value={JSON.stringify(days)} readOnly hidden />
    {days.map((day, dayIndex) => <article key={dayIndex} className="min-w-0 overflow-visible rounded-xl border border-surface-border bg-white shadow-sm">
      <div className="grid gap-3 border-b border-surface-border bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <TextInput label="Festival date" type="date" value={day.date} onChange={date => updateDay(dayIndex, { date })} />
        <TextInput label="Day label" value={day.label} onChange={label => updateDay(dayIndex, { label })} />
        <button type="button" onClick={() => setDays(current => current.filter((_, index) => index !== dayIndex))} className="min-h-11 rounded-lg px-3 text-sm font-bold text-red-700 hover:bg-red-50">Remove day</button>
      </div>
      <div className="space-y-3 p-3 sm:p-4">{day.items.map((item, itemIndex) => {
        const linked = segments.find(segment => segment.id === item.segmentId);
        return <div key={item.id ?? itemIndex} className="min-w-0 rounded-xl border border-surface-border bg-slate-50 p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><strong className="break-words text-sm text-navy-950">{linked?.title || item.title || `Entry ${itemIndex + 1}`}</strong><span className="text-xs text-slate-500">{item.startAt ? item.startAt.slice(11, 16) : item.time || "Time to be announced"}{item.venue ? ` · ${item.venue}` : ""}</span></div>
          {item.needsReview && <p className="mb-3 rounded-lg border border-amber-400 p-2 text-sm text-amber-800">Legacy slug “{item.segmentSlug}” has no exact match. Select the correct segment or mark this festival-wide.</p>}
          {item.time && !item.startAt && item.time !== "Time to be announced" && <p className="mb-3 text-xs text-slate-600">Existing time label: {item.time}. Add a start and end to replace it with precise Dhaka time.</p>}
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <SegmentPicker value={item.segmentId ?? ""} segments={segments} onChange={id => { const segment = segments.find(value => value.id === id); updateItem(dayIndex, itemIndex, { segmentId: id, segmentSlug: segment?.slug ?? "", needsReview: false, title: segment?.title ?? (item.segmentId ? "" : item.title) }); }} />
            {!item.segmentId && <TextInput label="Festival-wide title" value={item.title} onChange={title => updateItem(dayIndex, itemIndex, { title })} />}
            <label className="text-xs font-extrabold text-navy-900">Period type<Select value={item.kind ?? "session"} onChange={event => updateItem(dayIndex, itemIndex, { kind: event.target.value as "session" | "continuous" })}><option value="session">Separate daily session</option><option value="continuous">One continuous period</option></Select></label>
            <div className="hidden sm:block" />
            <label className="text-xs font-extrabold text-navy-900">Starts (Dhaka time)<input type="datetime-local" value={item.startAt ?? ""} onChange={event => updateItem(dayIndex, itemIndex, { startAt: event.target.value })} className="mt-1.5 min-h-11 w-full min-w-0 rounded-lg border border-surface-border bg-white px-3 text-sm" /></label>
            <label className="text-xs font-extrabold text-navy-900">Ends (Dhaka time)<input type="datetime-local" value={item.endAt ?? ""} onChange={event => updateItem(dayIndex, itemIndex, { endAt: event.target.value })} className="mt-1.5 min-h-11 w-full min-w-0 rounded-lg border border-surface-border bg-white px-3 text-sm" /></label>
            <TextInput label="Venue (optional)" value={item.venue ?? ""} onChange={venue => updateItem(dayIndex, itemIndex, { venue })} />
            <TextInput label="Description (optional)" value={item.description ?? ""} onChange={description => updateItem(dayIndex, itemIndex, { description })} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={itemIndex === 0} onClick={() => moveItem(dayIndex, itemIndex, -1)} className="min-h-10 rounded-lg px-3 text-sm font-bold hover:bg-science-50 disabled:opacity-40">Move up</button><button type="button" disabled={itemIndex === day.items.length - 1} onClick={() => moveItem(dayIndex, itemIndex, 1)} className="min-h-10 rounded-lg px-3 text-sm font-bold hover:bg-science-50 disabled:opacity-40">Move down</button><button type="button" onClick={() => updateDay(dayIndex, { items: day.items.filter((_, index) => index !== itemIndex) })} className="min-h-10 rounded-lg px-3 text-sm font-bold text-red-700 hover:bg-red-50">Remove entry</button></div>
        </div>;
      })}
      {!day.items.length && <p className="text-sm text-slate-500">No entries for this day yet.</p>}
      <button type="button" onClick={() => updateDay(dayIndex, { items: [...day.items, { id: crypto.randomUUID(), title: "", venue: "", description: "", kind: "session" }] })} className="min-h-11 rounded-lg bg-navy-950 px-4 text-sm font-bold text-white">+ Add entry</button></div>
    </article>)}
    {!days.length && <EmptyRows>No schedule days added yet.</EmptyRows>}
  </FieldShell>;
}
