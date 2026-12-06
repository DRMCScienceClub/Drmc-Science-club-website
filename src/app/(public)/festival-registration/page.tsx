import Link from "next/link";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {EmailLookup,PlaceResponse} from "./lookup";

export const dynamic="force-dynamic";
type Row={id:string;festival:string;festivalSlug:string;segment:string;segmentSlug:string;number:string;name:string;team:string;institution:string;grade:string|null;category:string;status:string;verification:string;expiresAt:string|null;teamReady:boolean};
export default async function RegistrationLookup({searchParams}:{searchParams:Promise<{number?:string;error?:string}>}){
  const params=await searchParams;
  const client=await createSupabaseServerClient();
  const {data:user}=await client.auth.getUser();
  const verified=!!user.user?.email_confirmed_at;
  const number=params.number?.trim().slice(0,40)||null;
  const {data,error}=verified?await client.rpc("my_festival_registrations",{p_number:number}):{data:null,error:null};
  const rows=Array.isArray(data)?data as Row[]:[];
  return <main className="mx-auto max-w-4xl space-y-8 px-4 py-12 sm:px-8">
    <Link href="/festivals" className="font-bold text-science-700 underline">Back to festivals</Link>
    <header><p className="text-sm font-bold uppercase tracking-wider text-teal-700">Festival registration</p><h1 className="mt-2 font-display text-3xl font-extrabold">Find my registration</h1><p className="mt-3">Verify your email to see your places and print confirmed cards. Teammates can verify their own places here.</p></header>
    <EmailLookup/>
    {params.error&&<p role="alert">The verification link expired or could not be used. Request a new link.</p>}
    {verified&&<section className="space-y-4"><h2 className="text-2xl font-bold">Registrations for {user.user?.email}</h2>
      <form className="flex flex-wrap gap-3"><label>Registration number (optional)<input name="number" defaultValue={number??""} className="ml-2 rounded-lg border border-surface-border p-2"/></label><button className="rounded-lg border px-3 py-2 font-bold">Find</button></form>
      {error?<p>Unable to load registrations right now.</p>:rows.length===0?<p>No matching registrations are available for this verified email.</p>:
        <div className="grid gap-4">{rows.map(row=><article key={row.id} className="surface-card rounded-2xl border border-surface-border p-5"><h3 className="text-lg font-bold">{row.festival} · {row.segment}</h3><p>Registration No.: <strong>{row.number}</strong></p><p>{row.team||row.name} · {row.institution}{row.grade?` · Class ${row.grade}`:""}{row.category?` · ${row.category}`:""}</p><p>Status: {row.status==="cancelled"?"Cancelled":row.verification==="verified"?(row.teamReady?"Confirmed":"Waiting for teammates"):row.verification==="expired"?"Expired":"Pending email verification"}</p>
          {row.status==="registered"&&row.verification==="pending"&&<PlaceResponse id={row.id} team={!!row.team}/>}
          {row.status==="registered"&&row.verification==="verified"&&row.teamReady&&<Link className="mt-3 inline-block font-bold text-science-700 underline" href={`/festival-registration/card/${encodeURIComponent(row.id)}`}>View card</Link>}
        </article>)}</div>}
    </section>}
  </main>;
}
