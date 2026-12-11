import { RecoverySession } from "./recovery-session";
export const dynamic = "force-dynamic";
export default function ResetPasswordPage() {
  return <main className="science-grid grid min-h-screen place-items-center px-4 py-8"><section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-soft sm:p-10"><p className="eyebrow">Administrator access</p><h1 className="mt-3 font-display text-3xl font-extrabold text-navy-950">Set a new password</h1><RecoverySession /></section></main>;
}
