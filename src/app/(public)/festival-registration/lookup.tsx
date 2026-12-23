"use client";

import {useRouter} from "next/navigation";
import {useState} from "react";

export function NumberLookup(){
  const router=useRouter();
  const [number,setNumber]=useState("");
  const [error,setError]=useState("");
  function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const value=number.trim().toUpperCase();
    if(!/^[A-Z0-9]{10,20}$/.test(value)){
      setError("Enter the complete registration number shown on your confirmation.");
      return;
    }
    setError("");
    router.push(`/festival-registration/card/${encodeURIComponent(value)}`);
  }
  return <section className="surface-card rounded-2xl border border-surface-border p-6 sm:p-8">
    <form className="space-y-5" onSubmit={submit}>
      <label className="block font-semibold" htmlFor="registration-number">Registration number</label>
      <input id="registration-number" name="registration-number" className="w-full rounded-xl border border-surface-border px-4 py-3 uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-500" autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={20} value={number} onChange={event=>{setNumber(event.target.value);setError("");}} aria-invalid={!!error} aria-describedby={error?"registration-number-error":undefined}/>
      {error&&<p id="registration-number-error" role="alert" className="text-red-600">{error}</p>}
      <button className="min-h-11 rounded-xl bg-navy-950 px-6 py-3 font-bold text-white shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-500">Find registration card</button>
    </form>
    <p className="mt-5 text-sm">This lookup only displays a registration card. To confirm or change participation, use the verification instructions sent to the registered email address.</p>
  </section>;
}
