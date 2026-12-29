"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { parseResultLines } from "@/lib/result-lines";
import { linkedResultForRegistration, registrationSearchPage } from "@/lib/result-registration-selection";
import { FestivalResultDetails } from "@/components/festival-result-details";
import type { FestivalResult } from "@/types/content";
import { findRegistration, saveResult } from "./actions";

type Row = Record<string, unknown>;
type Hit = Awaited<ReturnType<typeof findRegistration>>[number];
type Segment = { slug: string; title: string; resultCategories?: string; categoryRules?: { name: string }[] };

const input = "mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-surface-border bg-white px-3 py-2 text-sm text-navy-950 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-600";
const action = "inline-flex min-h-11 items-center justify-center rounded-xl bg-navy-950 px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-600 disabled:cursor-not-allowed disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-xl border border-surface-border bg-white px-4 text-sm font-bold text-navy-950 shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-600";
const surface = "rounded-2xl border border-surface-border bg-white p-4 shadow-card sm:p-5";

function text(row: Row, key: string) { return String(row[key] ?? ""); }
function labelField(label: string, name: string, value: string, onChange: (value: string) => void, options?: { required?: boolean; placeholder?: string }) {
  return <label className="block min-w-0 text-sm font-bold text-navy-950">{label}{options?.required ? " *" : ""}<input className={input} name={name} value={value} required={options?.required} placeholder={options?.placeholder ?? `Enter ${label.toLowerCase()}…`} onChange={event => onChange(event.target.value)} /><span className="mt-1 block text-xs font-normal text-slate-500">{name === "private" ? "Visible to admins only." : "Enter the details for this result; the example is not saved."}</span></label>;
}

function ResultPanel({ row, festival, segment, segments, sources, canDelete, autoExpand, onSaved }: {
  row: Row; festival: string; segment: string; segments: Segment[]; sources: { name: string; url: string }[];
  canDelete: boolean; autoExpand?: boolean; onSaved: (id: string, updated?: Row) => void;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(!!autoExpand);
  const [edit, setEdit] = useState<Row>({ ...row });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [preview, setPreview] = useState<FestivalResult | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => { if (!autoExpand) return; const frame = requestAnimationFrame(() => { setExpanded(true); panelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }); return () => cancelAnimationFrame(frame); }, [autoExpand]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const update = (key: string, value: unknown) => { setEdit(current => ({ ...current, [key]: value })); setDirty(true); setFeedback(""); };
  const editSegment = text(edit, "segment_slug") || segment;
  const currentSegment = segments.find(item => item.slug === editSegment);
  const categories = [...new Set([...(currentSegment?.categoryRules ?? []).map(category => category.name), ...(currentSegment?.resultCategories ?? "").split(",").map(item => item.trim()).filter(Boolean)])];
  const recipient = text(edit, "recipient") || text(edit, "project") || "Untitled result";
  const status = text(edit, "status") === "published" ? "Published" : "Draft";
  const position = text(edit, "position") || (Array.isArray(edit.awards) ? (edit.awards as string[])[0] : "") || "Position not set";
  const isTeam = text(edit, "result_type") === "team";
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const operation = submitter?.value ?? "draft";
    if (operation === "delete" && !window.confirm("Delete this result?")) return;
    data.set("operation", operation);
    setBusy(true); setFeedback("");
    try {
      const message = await saveResult(data);
      setFeedback(message);
      if (message === "Saved.") {
        const updated: Row = { ...edit, status: operation === "publish" ? "published" : "draft", segment_slug: segment };
        onSaved(String(edit.id), operation === "delete" ? undefined : updated);
        setDirty(false);
        if (operation === "delete") setExpanded(false);
        router.refresh();
      }
    } catch { setFeedback("Save failed. Your entered values are still here."); }
    finally { setBusy(false); }
  }
  return <article ref={panelRef} className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-card">
    <button type="button" aria-expanded={expanded} aria-controls={`result-editor-${String(edit.id)}`} onClick={() => setExpanded(value => !value)} className="flex min-h-[76px] w-full min-w-0 items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-science-600 sm:px-5">
      <span className="min-w-0"><span className="block break-words font-extrabold text-navy-950">{recipient}</span><span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-slate-600"><span>{segments.find(item => item.slug === text(edit, "segment_slug"))?.title ?? currentSegment?.title ?? "Legacy segment"}</span><span>{position}</span></span></span>
      <span className="flex shrink-0 items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${status === "Published" ? "bg-teal-100 text-teal-800" : "bg-amber-100 text-amber-900"}`}>{status}</span><span aria-hidden="true" className="text-science-700">{expanded ? "Collapse −" : "Expand +"}</span></span>
    </button>
    <form id={`result-editor-${String(edit.id)}`} onSubmit={submit} hidden={!expanded} className="border-t border-surface-border p-4 sm:p-5">
      {Object.entries({ festival, segment: editSegment, id: text(edit, "id"), version: text(edit, "updated_at"), originalSegment: text(edit, "segment_slug"), registration: text(edit, "registration_id") }).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <p className={`mb-4 rounded-xl px-3 py-2 text-sm font-semibold ${dirty ? "bg-amber-50 text-amber-900" : "bg-slate-50 text-slate-600"}`} role="status">{dirty ? "Unsaved changes · collapsing this panel keeps your edits." : "Saved result · edits are not saved until you choose Save draft or Publish."}</p>
      {!!edit.registration_id && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border bg-slate-50 p-3 text-sm"><span><span className="font-semibold">Linked registration:</span> {text(edit, "number") || "Registration linked"}</span><button type="button" className="min-h-11 rounded-lg px-3 font-bold text-science-700 underline" onClick={() => update("registration_id", "")}>Unlink</button></div>}
      <section className="space-y-4"><div><h3 className="text-base font-extrabold text-navy-950">Participant or team</h3><p className="mt-1 text-sm text-slate-600">The public name and identifying details for this result.</p></div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2"><label className="block text-sm font-bold text-navy-950">Entry type *<select className={input} name="type" value={text(edit, "result_type") || "individual"} onChange={event => update("result_type", event.target.value)}><option value="individual">Individual</option><option value="team">Team</option></select></label>
          {labelField(isTeam ? "Team name" : "Participant name", "recipient", text(edit, "recipient"), value => update("recipient", value), { required: true })}
          {labelField("Project title", "project", text(edit, "project"), value => update("project", value))}
          {categories.length > 0 && <label className="block text-sm font-bold text-navy-950">Category<select name="category" className={input} value={text(edit, "category")} onChange={event => update("category", event.target.value)}><option value="">Select category</option>{categories.map(category => <option key={category}>{category}</option>)}</select></label>}
          {isTeam && <label className="block text-sm font-bold text-navy-950 sm:col-span-2">Team members <span className="font-normal text-slate-600">(one name per line)</span><textarea className={`${input} min-h-28`} name="members" value={(edit.members as string[] ?? []).join("\n")} onChange={event => update("members", parseResultLines(event.target.value))} />{!edit.registration_id && <span className="mt-2 block"><Checkbox name="missing" checked={!!edit.historical_missing} onChange={event => update("historical_missing", event.target.checked)} /> Member names unavailable in historical source</span>}</label>}
          {labelField("Institution", "institution", text(edit, "institution"), value => update("institution", value))}
          {labelField("Class / grade", "grade", text(edit, "grade"), value => update("grade", value))}
        </div>
      </section>
      <section className="mt-6 space-y-4 border-t border-surface-border pt-5"><div><h3 className="text-base font-extrabold text-navy-950">Position and awards</h3><p className="mt-1 text-sm text-slate-600">Add a placing, special awards, or a tie note.</p></div><div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-bold text-navy-950">Position or medal<input className={input} name="position" value={text(edit, "position")} onChange={event => update("position", event.target.value)} placeholder="For example, Champion or 1st Runner-up" /></label>
        <label className="block text-sm font-bold text-navy-950 sm:col-span-2">Special awards <span className="font-normal text-slate-600">(one per line)</span><textarea className={`${input} min-h-24`} name="awards" value={(edit.awards as string[] ?? []).join("\n")} onChange={event => update("awards", parseResultLines(event.target.value))} /></label>
        <div className="flex flex-wrap gap-x-5 gap-y-3"><label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-navy-950"><Checkbox name="across" checked={!!edit.across_categories} onChange={event => update("across_categories", event.target.checked)} />Across categories</label><label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-navy-950"><Checkbox name="tie" checked={!!edit.is_tie} onChange={event => update("is_tie", event.target.checked)} />Tied placing</label></div>
      </div></section>
      <section className="mt-6 space-y-4 border-t border-surface-border pt-5"><div><h3 className="text-base font-extrabold text-navy-950">Additional details</h3><p className="mt-1 text-sm text-slate-600">Public notes appear with the result. Private notes are admin-only.</p></div><div className="grid gap-4 sm:grid-cols-2">
        {labelField("Public note", "note", text(edit, "public_note"), value => update("public_note", value))}
        {labelField("Private admin note", "private", text(edit, "private_note"), value => update("private_note", value))}
        <label className="block text-sm font-bold text-navy-950">Source poster or reference<input className={input} name="source" value={text(edit, "source_reference")} list={`result-sources-${String(edit.id)}`} onChange={event => update("source_reference", event.target.value)} /><datalist id={`result-sources-${String(edit.id)}`}>{sources.map(source => <option key={source.url} value={source.url}>{source.name}</option>)}</datalist></label>
        {labelField("Display order", "order", text(edit, "sort_order"), value => update("sort_order", value))}
      </div></section>
      <section className="mt-6 space-y-4 border-t border-surface-border pt-5"><div><h3 className="text-base font-extrabold text-navy-950">Publication</h3><p className="mt-1 text-sm text-slate-600">Drafts are visible only in the admin CMS. Published results appear publicly.</p></div>
        <button className={secondary} type="button" onClick={() => setPreview({ segment: editSegment, recipient: text(edit, "recipient"), position: text(edit, "position"), institution: text(edit, "institution"), grade: text(edit, "grade"), category: text(edit, "category"), project: text(edit, "project"), members: edit.members as string[] ?? [], awards: edit.awards as string[] ?? [], historical_missing: !!edit.historical_missing, public_note: text(edit, "public_note"), source_reference: text(edit, "source_reference") })}>Preview result</button>
        {preview && <article className="surface-card rounded-xl border border-surface-border p-4"><p className="font-bold text-teal-700">{preview.position}</p><h4 className="mt-1 font-bold text-navy-950">{preview.recipient}</h4><FestivalResultDetails result={preview} /><p className="mt-2 text-sm text-slate-600">{[preview.institution, preview.grade, preview.category].filter(Boolean).join(" · ")}</p></article>}
      </section>
      <div className="sticky bottom-0 mt-6 flex flex-wrap gap-3 border-t border-surface-border bg-white/95 py-4 backdrop-blur"><button className={secondary} disabled={busy} value="draft">{busy ? "Saving…" : "Save draft"}</button><button className={action} disabled={busy} value="publish">{busy ? "Saving…" : "Publish"}{text(edit, "status") === "published" ? " changes" : " result"}</button>{canDelete && text(edit, "updated_at") && <button className="min-h-11 rounded-xl border border-red-300 px-4 text-sm font-bold text-red-700 hover:bg-red-50" disabled={busy} value="delete">Delete result</button>}</div>
      <p role="status" className="mt-2 text-sm font-bold text-teal-800">{feedback}</p>
    </form>
  </article>;
}

export function ResultEditor({ festival, segments, rows: initialRows, sources, canDelete }: { sources: { name: string; url: string }[]; festival: string; segments: Segment[]; rows: Row[]; canDelete: boolean }) {
  const [rows, setRows] = useState(initialRows);
  const [segment, setSegment] = useState(segments[0]?.slug ?? "");
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [lookup, setLookup] = useState("");
  const [searchPage, setSearchPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [filter, setFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [newRows, setNewRows] = useState<Row[]>([]);
  const [expandId, setExpandId] = useState("");
  const moreRef = useRef<HTMLDivElement>(null);
  const currentSegment = segments.find(item => item.slug === segment);
  const categories = [...new Set([...(currentSegment?.categoryRules ?? []).map(category => category.name), ...(currentSegment?.resultCategories ?? "").split(",").map(item => item.trim()).filter(Boolean)])];
  useEffect(() => {
    if (!search.trim()) return;
    let alive = true;
    const timer = setTimeout(async () => {
      setLookup("Searching…");
      try { const found = await findRegistration(festival, segment, search, searchPage); if (alive) { const page = registrationSearchPage(found); setHits(current => searchPage === 0 ? page.rows : [...current, ...page.rows]); setHasMore(page.hasMore); setLookup(page.rows.length || searchPage > 0 ? "" : "No registrations found."); } }
      catch { if (alive) setLookup("Search failed. Try again."); }
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [festival, segment, search, searchPage]);
  useEffect(() => {
    if (!hasMore || lookup === "Searching…" || !moreRef.current) return;
    const observer = new IntersectionObserver(entries => { if (entries[0]?.isIntersecting) setSearchPage(page => page + 1); }, { rootMargin: "150px" });
    observer.observe(moreRef.current); return () => observer.disconnect();
  }, [hasMore, lookup, searchPage]);
  const visible = [...rows, ...newRows].filter(row => (row.segment_slug === segment || !segments.some(item => item.slug === row.segment_slug)) && (!filter || filter === (text(row, "status") || "draft")) && (!typeFilter || typeFilter === row.result_type) && (!categoryFilter || categoryFilter === row.category));
  function start(hit?: Hit) {
    const same = (key: "category" | "grade" | "institution") => hit?.roster.every(member => member[key] === hit.roster[0][key]) ? hit.roster[0][key] : "";
    const row: Row = { id: crypto.randomUUID(), segment_slug: segment, registration_id: hit?.id ?? "", number: hit?.number ?? "", result_type: hit?.team ? "team" : "individual", recipient: hit?.team || hit?.roster[0]?.name || "", members: hit?.team ? hit.roster.map(member => member.name) : [], institution: same("institution"), category: same("category"), grade: same("grade"), status: "draft" };
    setNewRows(current => [...current.filter(item => item.id !== row.id), row]); setExpandId(String(row.id));
  }
  function saveLocal(id: string, updated?: Row) {
    if (!updated) { setRows(current => current.filter(row => String(row.id) !== id)); setNewRows(current => current.filter(row => String(row.id) !== id)); return; }
    const exists = rows.some(row => String(row.id) === id);
    if (exists) setRows(current => current.map(row => String(row.id) === id ? updated : row));
    setNewRows(current => current.map(row => String(row.id) === id ? updated : row));
  }
  return <div className="space-y-6">
    <section className={surface}><label className="block max-w-xl text-sm font-bold text-navy-950">Segment<select className={input} value={segment} onChange={event => { setSegment(event.target.value); setSearch(""); setHits([]); setLookup(""); setHasMore(false); setSearchPage(0); }} >{segments.map(item => <option value={item.slug} key={item.slug}>{item.title}</option>)}</select></label></section>
    <section className={surface}><div className="flex flex-wrap gap-3"><button type="button" className={action} onClick={() => document.getElementById("registration-search")?.focus()}>Find registration</button><button type="button" className={secondary} onClick={() => start()}>Add manually</button></div>
      <label className="mt-5 block text-sm font-bold text-navy-950">Find registration<input id="registration-search" className={input} value={search} onChange={event => { setHits([]); setLookup(""); setHasMore(false); setSearchPage(0); setSearch(event.target.value); }} placeholder="Registration number, participant, team or institution" /></label>
      {lookup && <p role="status" className="mt-2 text-sm text-slate-600">{lookup}</p>}
      {!!search.trim() && <div className="mt-4 grid gap-3 sm:grid-cols-2">{hits.map(hit => {
        const linked = linkedResultForRegistration([...rows, ...newRows], hit.id);
        const memberSummary = hit.roster.map(member => <li key={`${member.name}-${member.grade}-${member.category}`} className="break-words border-t border-surface-border pt-2 first:border-0 first:pt-0"><span className="font-semibold">{member.name}</span><dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-600"><div><dt className="inline font-bold">Institution: </dt><dd className="inline">{member.institution || "Not listed"}</dd></div><div><dt className="inline font-bold">Class: </dt><dd className="inline">{member.grade ? `Class ${member.grade}` : "Not listed"}</dd></div><div><dt className="inline font-bold">Category: </dt><dd className="inline">{member.category || "Not listed"}</dd></div></dl></li>);
        return <article key={hit.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-surface-border bg-slate-50 p-4 text-sm shadow-sm"><div className="min-w-0"><h4 className="break-words font-extrabold text-navy-950">{hit.team || hit.roster[0]?.name || "Participant"}</h4><dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-600"><div><dt className="inline font-bold">Registration: </dt><dd className="inline break-all">{hit.number}</dd></div><div><dt className="inline font-bold">Segment: </dt><dd className="inline">{currentSegment?.title ?? "Selected segment"}</dd></div><div><dt className="inline font-bold">Entry: </dt><dd className="inline">{hit.team ? "Team" : "Individual"}</dd></div><div><dt className="inline font-bold">Status: </dt><dd className="inline">Confirmed</dd></div></dl></div><ul className="space-y-2">{memberSummary}</ul><button type="button" className={linked ? secondary : `${action} mt-auto`} onClick={() => { if (linked) { setFilter(""); setTypeFilter(""); setCategoryFilter(""); setExpandId(String(linked.id)); } else start(hit); }}>{linked ? "Edit existing result" : "Add to results"}</button></article>;
      })}</div>}
      {hasMore && search.trim() && <div ref={moreRef} role="status" className="mt-4 text-center text-sm text-slate-600">Loading more registrations…</div>}
    </section>
    <section className={surface}><div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="text-lg font-extrabold text-navy-950">Saved results</h3><p className="mt-1 text-sm text-slate-600">{visible.length} {visible.length === 1 ? "result" : "results"} for {currentSegment?.title ?? "this segment"}</p></div></div>
      {rows.length + newRows.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-surface-border bg-slate-50 px-5 py-8 text-center"><p className="font-bold text-navy-950">No results saved yet</p><p className="mt-1 text-sm text-slate-600">Find a confirmed registration or add a historical result manually.</p></div> : <>
        <div className="mt-4 grid gap-3 sm:grid-cols-3"><label className="block text-xs font-bold uppercase tracking-wide text-slate-600">Publication<select className={input} value={filter} onChange={event => setFilter(event.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option></select></label><label className="block text-xs font-bold uppercase tracking-wide text-slate-600">Entry type<select className={input} value={typeFilter} onChange={event => setTypeFilter(event.target.value)}><option value="">All types</option><option value="individual">Individual</option><option value="team">Team</option></select></label><label className="block text-xs font-bold uppercase tracking-wide text-slate-600">Category<select className={input} value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}><option value="">All categories</option>{categories.map(category => <option key={category}>{category}</option>)}</select></label></div>
        <div className="mt-4 space-y-3">{[...rows, ...newRows].map(row => {
          const matches = (row.segment_slug === segment || !segments.some(item => item.slug === row.segment_slug)) && (!filter || filter === (text(row, "status") || "draft")) && (!typeFilter || typeFilter === row.result_type) && (!categoryFilter || categoryFilter === row.category);
          return <div key={String(row.id)} hidden={!matches}><ResultPanel row={row} festival={festival} segment={segment} segments={segments} sources={sources} canDelete={canDelete} autoExpand={expandId === String(row.id)} onSaved={saveLocal} /></div>;
        })}</div>
        {visible.length === 0 && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No saved results match these filters.</p>}
      </>}
    </section>
  </div>;
}
