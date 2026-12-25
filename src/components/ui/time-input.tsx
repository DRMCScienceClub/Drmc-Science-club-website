"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { displayScheduleTime, storeScheduleTime, storeTwentyFourHourTime, type Meridiem } from "@/lib/schedule-time-display";

export function TimeInput({ label, value, onChange, allow24Hour = false }: { label: string; value: string; onChange: (value: string) => void; allow24Hour?: boolean }) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const initial = displayScheduleTime(value);
  const [format, setFormat] = useState<"12" | "24">("12");
  const [draft, setDraft] = useState(initial.text);
  const [meridiem, setMeridiem] = useState<Meridiem>(initial.meridiem);
  const [open, setOpen] = useState(false);
  const lastEmitted = useRef(value);
  const parsed = format === "24" ? storeTwentyFourHourTime(draft) : storeScheduleTime(draft, meridiem);
  const invalid = draft !== "" && parsed === null;
  const selectedHour = parsed ? Number(format === "24" ? parsed.slice(0, 2) : displayScheduleTime(parsed).text.slice(0, 2)) : 9;
  const selectedMinute = parsed ? Number(parsed.slice(3)) : 0;

  useEffect(() => {
    if (lastEmitted.current === value) return;
    const display = displayScheduleTime(value);
    setDraft(format === "24" ? value : display.text);
    setMeridiem(display.meridiem);
    lastEmitted.current = value;
  }, [value, format]);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, [open]);

  function updateTime(next: string, nextMeridiem = meridiem) {
    setDraft(next);
    setMeridiem(nextMeridiem);
    const stored = next === "" ? "" : (format === "24" ? storeTwentyFourHourTime(next) : storeScheduleTime(next, nextMeridiem)) ?? next;
    lastEmitted.current = stored;
    onChange(stored);
  }

  function changeFormat(next: "12" | "24") {
    if (next === format) return;
    const stored = format === "24" ? storeTwentyFourHourTime(draft) : storeScheduleTime(draft, meridiem);
    setFormat(next);
    if (stored) {
      const display = displayScheduleTime(stored);
      setDraft(next === "24" ? stored : display.text);
      setMeridiem(display.meridiem);
    }
  }

  function pickTime(hour: number, minute: number) {
    updateTime(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
  }

  return <div ref={rootRef} className="relative min-w-0 text-xs font-extrabold text-navy-900">
    <div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor={id}>{label}</label>{allow24Hour && <div className="schedule-format-switch" role="group" aria-label={`${label} display format`}>{(["12", "24"] as const).map(option => <button key={option} type="button" aria-pressed={format === option} onClick={() => changeFormat(option)}>{option}-hour</button>)}</div>}</div>
    <div className="schedule-time-shell mt-1.5 flex min-h-12 min-w-0 items-center rounded-lg pl-2 pr-1">
      <button type="button" className="schedule-time-icon" aria-label={`Choose ${label.toLowerCase()}`} aria-expanded={open} aria-controls={`${id}-picker`} onClick={() => setOpen(!open)}><Icon name="clock" className="size-4" /></button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={format === "24" ? "HH:mm" : "hh:mm"}
        pattern={format === "24" ? "([01][0-9]|2[0-3]):[0-5][0-9]" : "(0?[1-9]|1[0-2]):[0-5][0-9]"}
        title={format === "24" ? "Enter 24-hour time, for example 16:45" : "Enter 12-hour time, for example 04:45 PM"}
        maxLength={5}
        value={draft}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={event => updateTime(event.target.value)}
        className="schedule-time-input min-h-10 min-w-0 flex-1 px-2 text-sm font-semibold tabular-nums outline-none"
      />
      {format === "12" && <div className="schedule-meridiem flex shrink-0 rounded-md p-0.5" aria-label="Time of day">
        {(["AM", "PM"] as const).map(option => <button key={option} type="button" aria-label={`${label}: ${option}`} aria-pressed={meridiem === option} onClick={() => updateTime(draft, option)} className="min-h-10 min-w-10 rounded px-2 text-xs font-bold">{option}</button>)}
      </div>}
    </div>
    {invalid && <p id={`${id}-error`} className="mt-1 text-xs font-semibold text-red-700">{format === "24" ? "Enter a time from 00:00 to 23:59." : "Enter a time from 1:00 to 12:59, then choose AM or PM."}</p>}
    {open && <div id={`${id}-picker`} className="schedule-time-picker absolute left-0 top-full z-50 mt-2 w-full min-w-[15rem] max-w-[22rem] rounded-xl p-3 shadow-xl" role="group" aria-label={`${label} picker`}>
      <p className="mb-2 text-xs font-bold text-slate-600">Scroll to choose, or type above</p>
      <div className="grid grid-cols-2 gap-2">
        <div><p className="mb-1 text-center text-xs font-bold">Hour</p><div className="schedule-time-options" role="group" aria-label="Hour">{Array.from({ length: format === "24" ? 24 : 12 }, (_, index) => format === "24" ? index : index + 1).map(hour => <button key={hour} type="button" aria-pressed={selectedHour === hour} onClick={() => pickTime(hour, selectedMinute)}>{String(hour).padStart(2, "0")}</button>)}</div></div>
        <div><p className="mb-1 text-center text-xs font-bold">Minute</p><div className="schedule-time-options" role="group" aria-label="Minute">{Array.from({ length: 60 }, (_, minute) => <button key={minute} type="button" aria-pressed={selectedMinute === minute} onClick={() => pickTime(selectedHour, minute)}>{String(minute).padStart(2, "0")}</button>)}</div></div>
      </div>
      <button type="button" onClick={() => setOpen(false)} className="mt-2 min-h-11 w-full rounded-lg border border-surface-border text-sm font-bold hover:bg-science-50">Done</button>
    </div>}
  </div>;
}

