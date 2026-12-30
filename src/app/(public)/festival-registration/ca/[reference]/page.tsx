import Link from "next/link";
import {notFound} from "next/navigation";
import {ClubQrCode} from "@/components/features/club-qr-code";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {campusAmbassadorQrUrl} from "@/lib/registration-qr";
import {CaResendForm} from "../resend-form";
import {caReferencePattern} from "@/lib/campus-ambassador";

export const dynamic="force-dynamic";
export const metadata={title:"Campus Ambassador QR code",robots:{index:false,follow:false}};

export default async function CampusAmbassadorQrPage({params}:{params:Promise<{reference:string}>}) {
  const {reference}=await params;
  if(!caReferencePattern.test(reference)) notFound();
  const {data,error}=await createSupabaseAdminClient().from("campus_ambassador_applications")
    .select("reference_code,email_verified_at").eq("reference_code",reference).maybeSingle();
  if(error){
    const category=error.code==="42703"||error.code==="PGRST204"||/email_verified_at.*(?:does not exist|not found)/i.test(error.message)
      ? "verification_migration_missing"
      : /fetch failed|network|EAI_AGAIN|ENOTFOUND/i.test(`${error.message} ${error.details??""}`)
        ? "database_unreachable"
        : "database_query_failed";
    console.error("Campus Ambassador QR lookup failed",{category,code:error.code||"none"});
    return <main className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-8">
      <Link href="/festival-registration" className="font-bold text-science-700 underline">Back to Find my registration</Link>
      <section role="alert" className="surface-card rounded-2xl border border-surface-border p-6 text-center shadow-card sm:p-8">
        <h1 className="font-display text-2xl font-bold">Registration status unavailable</h1>
        <p className="mt-3">We couldn&apos;t check your email verification status right now. Your QR code will be available after verification. Please try again shortly.</p>
        <a href={`/festival-registration/ca/${reference}`} className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-science-700 px-5 py-2 font-bold text-white">Try again</a>
      </section>
    </main>;
  }
  if(!data)notFound();
  return <main className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-8">
    <Link href="/festival-registration" className="font-bold text-science-700 underline">Back to Find my registration</Link>
    <section className="surface-card rounded-2xl border border-surface-border p-6 text-center shadow-card sm:p-8">
      <p className="text-sm font-bold uppercase tracking-wider text-teal-700">Campus Ambassador application</p>
      <h1 className="mt-2 font-display text-2xl font-bold">{data.email_verified_at?"Your QR code":"Verify your email to complete registration"}</h1>
      <p className="mt-3 text-sm">Reference <strong className="font-mono">{reference}</strong></p>
      {data.email_verified_at?<><div className="mt-6"><ClubQrCode value={campusAmbassadorQrUrl(reference)} label="Scan at the festival Campus Ambassador desk"/></div><p className="mt-5 text-sm">Your email is verified and your registration is accepted. Show this QR code at the festival desk so staff can find your record and issue your ID card. This QR code is not an ID card.</p></>:<><p className="mt-5 text-sm">Your details are saved temporarily. Open the verification link sent to your email to complete registration and unlock your QR code. Festival staff will scan the QR code later only for ID card pickup.</p><CaResendForm reference={reference}/></>}
    </section>
  </main>;
}
