"use client";

import { useRef, useState } from "react";
import { Select } from "@/components/ui/select";
import type { FestivalSegment } from "@/types/content";
import { registerParticipant } from "./registration-action";

export function RegistrationForm({festival,segments}:{festival:string;segments:FestivalSegment[]}) {
  const request = useRef("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [reference,setReference] = useState("");
  if (reference) return <p role="status" className="mt-4 break-words">Registration confirmed. Keep your registration ID: <strong>{reference}</strong></p>;
  return <form className="mt-4 grid gap-3 rounded-xl bg-white p-4 text-sm text-navy-950" onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      request.current ||= crypto.randomUUID();
      const form = new FormData(event.currentTarget);
      form.set("request",request.current);
      const result = await registerParticipant(form);
      setReference(result.reference || "");
      setMessage(result.message || "");
    } catch {setMessage("Registration could not be confirmed. Please try again.");}
    finally {setBusy(false);}
  }}>
    <input type="hidden" name="festival" value={festival}/>
    <label>Event / segment<Select name="segment" required>{segments.map(s => <option key={s.slug} value={s.slug}>{s.title}{s.category && " · "+s.category}</option>)}</Select></label>
    {([["participant","Participant name",120],["institution","Institution",180],["email","Email for duplicate checking",254]] as const).map(([key,label,max]) => <label key={key}>{label}<input name={key} type={key==="email"?"email":"text"} required minLength={2} maxLength={max} className="block w-full rounded-lg border border-slate-300 px-3 py-2"/></label>)}
    <label>Team name (optional)<input name="team" maxLength={100} className="block w-full rounded-lg border border-slate-300 px-3 py-2"/></label>
    <button disabled={busy} className="rounded-lg bg-navy-950 p-3 font-bold text-white">{busy?"Registering…":"Register participant"}</button>
    {message && <p role="alert">{message}</p>}
  </form>;
}
