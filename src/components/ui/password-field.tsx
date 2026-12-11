"use client";

import { useState } from "react";

export function PasswordField({ name, label, autoComplete = "new-password", disabled = false }: {
  name: string; label: string; autoComplete?: string; disabled?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const id = `password-${name}`;
  return <div>
    <label htmlFor={id} className="block text-sm font-extrabold text-navy-900">{label}</label>
    <div className="relative mt-2">
      <input id={id} name={name} type={visible ? "text" : "password"} required minLength={8} maxLength={128}
        autoComplete={autoComplete} disabled={disabled}
        className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 pr-20 text-sm font-semibold text-navy-950 shadow-sm focus:border-science-500 focus:outline-none focus:ring-4 focus:ring-science-100 disabled:bg-slate-100" />
      <button type="button" disabled={disabled} aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        aria-pressed={visible} onClick={() => setVisible((current) => !current)}
        className="absolute right-2 top-1/2 min-h-10 -translate-y-1/2 rounded-lg px-3 text-xs font-bold text-science-700 hover:bg-science-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-500">
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  </div>;
}
