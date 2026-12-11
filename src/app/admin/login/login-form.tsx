"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { signInAction, type LoginState } from "@/app/admin/login/actions";

const initialState: LoginState = {};

export function LoginForm({
  configured,
  returnTo,
}: {
  configured: boolean;
  returnTo: string;
}) {
  const [state, action, pending] = useActionState(signInAction, initialState);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} aria-describedby="login-help login-error" className="mt-7">
      <input type="hidden" name="returnTo" value={returnTo} />
      <fieldset disabled={!configured || pending} className="space-y-5">
        <legend className="sr-only">Administrator credentials</legend>

        <div>
          <label htmlFor="admin-email" className="text-sm font-extrabold text-navy-900">
            Email address
          </label>
          <div className="relative mt-2">
            <Icon name="mail" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input id="admin-email" name="email" type="email" autoComplete="username" required aria-invalid={Boolean(state.fieldErrors?.email)} className="min-h-12 w-full rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-4 text-sm font-semibold text-navy-950 disabled:bg-slate-100" />
          </div>
          {state.fieldErrors?.email?.map((message) => <p key={message} className="mt-1.5 text-xs font-bold text-red-700">{message}</p>)}
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="admin-password" className="text-sm font-extrabold text-navy-900">Password</label>
            <Link href="/admin/forgot-password" className="text-xs font-bold text-science-700 underline-offset-2 hover:underline">Forgot password?</Link>
          </div>
          <div className="relative mt-2">
            <Icon name="shield" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input id="admin-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required aria-invalid={Boolean(state.fieldErrors?.password)} className="min-h-12 w-full rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-20 text-sm font-semibold text-navy-950 disabled:bg-slate-100" />
            <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)} className="absolute right-2 top-1/2 min-h-10 -translate-y-1/2 rounded-lg px-3 text-xs font-bold text-science-700 hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-500">{showPassword ? "Hide" : "Show"}</button>
          </div>
          {state.fieldErrors?.password?.map((message) => <p key={message} className="mt-1.5 text-xs font-bold text-red-700">{message}</p>)}
        </div>

        <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-navy-950 px-5 text-sm font-extrabold text-white transition-colors hover:bg-navy-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600">
          {pending ? "Signing in…" : configured ? "Sign in securely" : "Supabase setup required"}
          {!pending && <Icon name="arrow-right" className="size-4" />}
        </button>
      </fieldset>

      {state.error && <p id="login-error" role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold leading-6 text-red-900">{state.error}</p>}
    </form>
  );
}
