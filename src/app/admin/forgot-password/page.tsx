import Link from "next/link";
import { ResetRequestForm } from "./reset-request-form";
export default function ForgotPasswordPage() {
  return <main className="science-grid grid min-h-screen place-items-center px-4 py-8"><section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-soft sm:p-10"><p className="eyebrow">Administrator access</p><h1 className="mt-3 font-display text-3xl font-extrabold text-navy-950">Forgot password?</h1><p className="mt-3 text-sm leading-7 text-slate-600">Enter your administrator email address. We will send a reset link if the account exists.</p><ResetRequestForm /><Link href="/admin/login" className="mt-5 inline-block text-sm font-bold text-science-700">Back to sign in</Link></section></main>;
}
