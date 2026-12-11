import { RecoverySession } from "./recovery-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { isValidRecoveryMarker, recoveryCookie } from "@/lib/auth/recovery-marker";
export const dynamic = "force-dynamic";
export default async function ResetPasswordPage() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const marker = (await cookies()).get(recoveryCookie)?.value;
  const verifiedEmail = data.user && isValidRecoveryMarker(marker, data.user.id) ? data.user.email ?? null : null;
  return <main className="science-grid grid min-h-screen place-items-center px-4 py-8"><section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-soft sm:p-10"><p className="eyebrow">Administrator access</p><h1 className="mt-3 font-display text-3xl font-extrabold text-navy-950">Set a new password</h1><RecoverySession serverVerifiedEmail={verifiedEmail} /></section></main>;
}
