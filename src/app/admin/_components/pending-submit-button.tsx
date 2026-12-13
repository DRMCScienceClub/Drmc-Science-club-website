"use client";

import { useFormStatus } from "react-dom";

export function PendingSubmitButton({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} aria-disabled={pending} className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-500 disabled:cursor-wait disabled:opacity-60 ${className ?? ""}`}>{pending ? "Working…" : children}</button>;
}
