"use client";

import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useRef,useState} from "react";
import {Select} from "@/components/ui/select";
import {searchRegistrationCards} from "./contact-lookup-action";

type Mode="number"|"email"|"phone"|"ca_email"|"ca_phone";
type Row={festival:string;segment:string;participant:string;team:string;category:string;number:string;status:string;kind?:"ca"};

export function NumberLookup(){
  const router=useRouter();
  const [mode,setMode]=useState<Mode>("number"),[value,setValue]=useState("");
  const [rows,setRows]=useState<Row[]>([]),[page,setPage]=useState(0),[hasMore,setHasMore]=useState(false);
  const [searched,setSearched]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const moreRef=useRef<HTMLDivElement>(null);
  const label=mode==="number"?"Registration number":mode==="ca_email"?"Campus Ambassador email address":mode==="ca_phone"?"Campus Ambassador phone number":mode==="email"?"Registered email address":"Registered phone number";
  function reset(nextMode?:Mode){
    if(nextMode)setMode(nextMode);
    setValue("");setRows([]);setPage(0);setHasMore(false);setSearched(false);setMessage("");
  }
  async function search(nextPage=0){
    if(busy)return;
    const query=value.trim();
    if(mode==="number"){
      const number=query.toUpperCase();
      if(!/^[A-Z0-9]{10,20}$/.test(number)){setMessage("Enter a complete registration number.");return;}
      router.push(`/festival-registration/card/${encodeURIComponent(number)}`);
      return;
    }
    if(!query){setMessage("Enter your registered email address or phone number.");return;}
    setBusy(true);setMessage("");
    try{
      const result=await searchRegistrationCards(mode,query,nextPage);
      if(!result.ok){setRows([]);setSearched(false);setMessage(result.message);return;}
      setRows(current=>nextPage===0?result.rows:[...current,...result.rows]);setPage(nextPage);setHasMore(result.hasMore);setSearched(true);
    }finally{setBusy(false);}
  }
  useEffect(()=>{
    if(!searched||!hasMore||busy||!moreRef.current)return;
    const observer=new IntersectionObserver(entries=>{if(entries[0]?.isIntersecting)void search(page+1);},{rootMargin:"150px"});
    observer.observe(moreRef.current);
    return()=>observer.disconnect();
  // The lookup value and page are captured from the current rendered search.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[searched,hasMore,busy,page]);
  return <section className="surface-card rounded-2xl border border-surface-border p-6 sm:p-8">
    <form className="space-y-5" onSubmit={event=>{event.preventDefault();void search();}}>
      <div className="grid gap-4 sm:grid-cols-[minmax(10rem,0.8fr)_minmax(0,2fr)]">
        <div className="min-w-0">
          <span id="lookup-mode-label" className="mb-2 block font-semibold">Search by</span>
          <Select id="lookup-mode" aria-labelledby="lookup-mode-label" disabled={busy} className="border-surface-border" value={mode} onChange={event=>reset(event.target.value as Mode)}>
            <option value="number">Registration number</option><option value="email">Registered email</option><option value="phone">Registered phone</option><option value="ca_email">Campus Ambassador email</option><option value="ca_phone">Campus Ambassador phone</option>
          </Select>
        </div>
        <label className="block font-semibold" htmlFor="registration-lookup">{label}
          <input id="registration-lookup" disabled={busy} name="registration-lookup" className="mt-2 block min-h-11 w-full rounded-xl border border-surface-border px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-500" type={mode.endsWith("email")?"email":mode.endsWith("phone")?"tel":"text"} inputMode={mode.endsWith("phone")?"tel":mode.endsWith("email")?"email":"text"} autoComplete={mode.endsWith("email")?"email":mode.endsWith("phone")?"tel":"off"} autoCapitalize={mode==="number"?"characters":"none"} spellCheck={false} required maxLength={mode.endsWith("email")?254:mode.endsWith("phone")?32:20} value={value} onChange={event=>{setValue(event.target.value);setRows([]);setSearched(false);setMessage("");}} />
        </label>
      </div>
      <button disabled={busy} className="min-h-11 rounded-xl bg-navy-950 px-6 py-3 font-bold text-white shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-500 disabled:opacity-60">{busy?"Searching…":mode==="number"?"Open registration card":mode.startsWith("ca_")?"Find Campus Ambassador registration":"Find registration cards"}</button>
    </form>
    {message&&<p role="alert" className="mt-4 text-sm text-red-600">{message}</p>}
    {searched&&<div className="mt-7 border-t border-surface-border pt-6">
      <h2 className="text-xl font-bold">{mode.startsWith("ca_")?"Campus Ambassador registrations":"Matching cards"}</h2>
      {rows.length===0?<p className="mt-3 text-sm">{mode.startsWith("ca_")?"No Campus Ambassador application was found for that contact. Check the details and try again.":"No cards to show for this search. Check the details and try again."}</p>:<ul className="mt-4 grid gap-3">{rows.map(row=><li key={row.number} className="rounded-xl border border-surface-border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="font-bold">{row.festival} · {row.segment}</p>{row.kind!=="ca"&&<p className="mt-1 text-sm">{row.team?`${row.team} · ${row.participant}`:row.participant}{row.category?` · ${row.category}`:""}</p>}<p className="mt-1 text-sm">{row.kind==="ca"?row.status:<>Registration No. <strong>{row.number}</strong> · {row.status}</>}</p></div><Link href={row.kind==="ca"?`/festival-registration/ca/${encodeURIComponent(row.number)}`:`/festival-registration/card/${encodeURIComponent(row.number)}`} className="inline-flex min-h-11 items-center rounded-xl border border-surface-border px-4 py-2 font-bold text-science-700 hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-500">{row.kind==="ca"?"View status and QR":"View card"}</Link></div>
      </li>)}</ul>}
      {hasMore&&<div ref={moreRef} role="status" className="mt-5 text-center text-sm">{busy?"Loading more cards…":"Scroll to see more cards"}</div>}
    </div>}
    <p className="mt-5 text-sm">Lookup is read-only. Campus Ambassador QR codes become available after email verification; festival staff use them later for ID card pickup.</p>
  </section>;
}
