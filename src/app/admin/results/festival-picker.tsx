"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

type FestivalOption = { id: string; title: string; year: number | null; edition: string | null };

export function FestivalPicker({ festivals, selected }: { festivals: FestivalOption[]; selected?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [value, setValue] = useState(selected ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const options = festivals.filter((festival) => `${festival.title} ${festival.year ?? ""} ${festival.edition ?? ""}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const chosen = festivals.find((festival) => festival.id === value);
  function choose(option: FestivalOption) {
    setValue(option.id);
    setQuery("");
    setOpen(false);
    input.current?.focus();
  }
  return <form onSubmit={(event) => { event.preventDefault(); if (value) router.push(`/admin/results?festival=${encodeURIComponent(value)}`); }} className="rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-7">
    <div className="grid items-end gap-4 md:grid-cols-[minmax(0,34rem)_auto]">
      <div className="relative min-w-0">
        <label htmlFor="festival-search" className="mb-2 block text-sm font-extrabold text-navy-950">Festival <span className="text-red-600" aria-label="required">*</span></label>
        <input ref={input} id="festival-search" role="combobox" aria-expanded={open} aria-controls="festival-options" aria-autocomplete="list" aria-activedescendant={open && options[active] ? `festival-option-${options[active].id}` : undefined} className="min-h-12 w-full rounded-xl border border-surface-border bg-white px-4 text-navy-950 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-science-500" placeholder={chosen ? `${chosen.title} · ${chosen.year ?? "Year unknown"}` : "Search festivals by name, year or edition"} value={query} onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); setValue(""); setActive(0); setOpen(true); }} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActive((index) => Math.min(index + 1, options.length - 1)); } if (event.key === "ArrowUp") { event.preventDefault(); setActive((index) => Math.max(index - 1, 0)); } if (event.key === "Enter" && open && options[active]) { event.preventDefault(); choose(options[active]); } }} onBlur={() => window.setTimeout(() => setOpen(false), 150)} />
        {open && <ul id="festival-options" role="listbox" className="absolute z-40 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-surface-border bg-white p-1 shadow-xl">{options.length ? options.map((option, index) => <li id={`festival-option-${option.id}`} key={option.id} role="option" aria-selected={value === option.id} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)} className={`cursor-pointer rounded-lg px-3 py-2 text-sm ${index === active ? "bg-science-100 text-science-800" : "text-navy-950 hover:bg-slate-50"}`}><span className="block font-bold">{option.title}</span><span className="block text-xs text-slate-600">{[option.year, option.edition].filter(Boolean).join(" · ") || "Date to be announced"}</span></li>) : <li className="px-3 py-4 text-sm text-slate-600">No matching festivals.</li>}</ul>}
      </div>
      <button type="submit" disabled={!value} className="min-h-12 rounded-xl bg-navy-950 px-6 text-sm font-extrabold text-white shadow-sm hover:bg-navy-800 focus-visible:ring-2 focus-visible:ring-science-500 disabled:cursor-not-allowed disabled:opacity-50">Manage results</button>
    </div>
  </form>;
}
