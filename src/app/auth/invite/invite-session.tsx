import Link from "next/link";

export function InviteSession() {
  return <div><p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold leading-6 text-amber-950">This older invitation link cannot activate administrator access. Ask a super administrator to send a new invitation.</p><Link href="/admin/login" className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-extrabold text-navy-950 hover:bg-slate-50">Return to administrator sign-in</Link></div>;
}
