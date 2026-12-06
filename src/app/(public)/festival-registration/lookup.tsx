"use client";
import {useState} from "react";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";
import {respondToPlace} from "./actions";

export function EmailLookup(){
  const [email,setEmail]=useState("");const [message,setMessage]=useState("");const [busy,setBusy]=useState(false);
  return <form className="surface-card space-y-4 rounded-2xl border border-surface-border p-6" onSubmit={async e=>{
    e.preventDefault();if(busy)return;setBusy(true);
    try {
      const client=createSupabaseBrowserClient();
      const {error}=await client.auth.signInWithOtp({email:email.trim().toLowerCase(),options:{shouldCreateUser:true,emailRedirectTo:window.location.origin+"/festival-registration/confirm"}});
      setMessage(error?"The verification request could not be completed. Please try again later.":
        "If this address can receive a verification link, check its inbox. Then return here to view your registrations.");
    } catch {setMessage("The verification request could not be completed. Please try again later.");}
    finally{setBusy(false);}
  }}>
    <h2 className="text-xl font-bold">Verify your email</h2>
    <p className="text-sm">Enter the email used for registration. We will send a private sign-in link.</p>
    <label className="block">Email address<input className="mt-2 w-full rounded-xl border border-surface-border p-3" type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
    <button disabled={busy} className="rounded-xl bg-navy-950 px-5 py-3 font-bold text-white disabled:opacity-50">{busy?"Requesting…":"Send verification link"}</button>
    {message&&<p role="status">{message}</p>}
  </form>;
}

export function PlaceResponse({id,team}:{id:string;team:boolean}){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  async function respond(accept:boolean){setBusy(true);const result=await respondToPlace(id,accept);setMessage(result.message);setBusy(false);if(!result.message.includes("could not"))window.location.reload();}
  return <div className="mt-3 flex flex-wrap gap-3">{team&&<p className="w-full text-sm">Declining cancels the entire team registration.</p>}<button disabled={busy} className="rounded-lg bg-science-700 px-3 py-2 font-bold text-white" onClick={()=>respond(true)}>Accept and verify my place</button><button disabled={busy} className="rounded-lg border px-3 py-2 font-bold" onClick={()=>respond(false)}>{team?"Decline team place":"Decline registration"}</button>{message&&<p role="status">{message}</p>}</div>;
}
