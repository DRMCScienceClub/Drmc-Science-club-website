import Link from "next/link";
import { cookies, headers } from "next/headers";
import { confirmationContext, localTestCookieValue } from "@/lib/registration-confirmation";
import { isLocalDevelopmentRequest, LOCAL_TEST_COOKIE } from "@/lib/local-registration-test";
import { ConfirmationForm } from "./confirmation-form";

export const dynamic="force-dynamic";
export default async function RegistrationConfirmation({searchParams}:{searchParams:Promise<{ref?:string}>}) {
  const {ref}=await searchParams;
  const context=ref?await confirmationContext(ref):null;
  const localTest=!!(context&&ref&&isLocalDevelopmentRequest(process.env.NODE_ENV,(await headers()).get("host"))&&
    (await cookies()).get(LOCAL_TEST_COOKIE)?.value===localTestCookieValue(ref));
  return <main className="mx-auto max-w-4xl space-y-8 px-4 py-12 sm:px-8">
    <Link href="/festivals" className="font-bold text-science-700 underline">Back to festivals</Link>
    <header><p className="text-sm font-bold uppercase tracking-wider text-teal-700">Festival registration</p><h1 className="mt-2 font-display text-3xl font-extrabold">Registration received — confirm your email.</h1></header>
    {context&&ref?<ConfirmationForm reference={ref} initial={context} localTest={localTest}/>:<section className="surface-card rounded-2xl border border-surface-border p-6"><p>This confirmation link is unavailable. If you have a pending registration, use the verification instructions sent to its registered email address. You can still find a read-only card using its registration number.</p><Link className="mt-4 inline-block font-bold text-science-700 underline" href="/festival-registration">Find my registration</Link></section>}
  </main>;
}
