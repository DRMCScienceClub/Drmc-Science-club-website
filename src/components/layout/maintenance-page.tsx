import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";

export function MaintenancePage() {
  return (
    <main className="site-canvas flex min-h-screen items-center justify-center px-4 py-12 sm:px-6">
      <section className="surface-card w-full max-w-2xl rounded-3xl border border-surface-border p-7 text-center shadow-card sm:p-12">
        <div className="mx-auto flex w-fit items-center justify-center rounded-2xl border border-surface-border bg-white/70 p-3 shadow-sm">
          <LogoMark className="h-14 w-24 sm:h-16 sm:w-28" />
        </div>
        <p className="eyebrow mt-7">DRMC Science Club</p>
        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">Website maintenance</h1>
        <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-slate-700 sm:text-lg sm:leading-8">
          Sorry, the website is currently under maintenance. Please check back soon.
        </p>
        <Link
          href="/admin/login"
          className="mt-8 inline-flex min-h-11 items-center justify-center rounded-xl bg-navy-950 px-6 py-3 text-sm font-extrabold text-white shadow-card transition hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-science-600"
        >
          Admin Login
        </Link>
      </section>
    </main>
  );
}
