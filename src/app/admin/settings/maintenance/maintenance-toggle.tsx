"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Checkbox } from "@/components/ui/checkbox";
import { setMaintenanceModeAction } from "@/app/admin/settings/maintenance/actions";

export function MaintenanceToggle({ initialEnabled }: { initialEnabled: boolean }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function change(next: boolean) {
    setMessage("");
    startTransition(async () => {
      try {
        const result = await setMaintenanceModeAction(next);
        setMessage(result.message);
        if (result.ok) {
          setEnabled(next);
          router.refresh();
        }
      } catch {
        setMessage("The maintenance setting could not be saved. Please try again.");
      }
    });
  }

  return (
    <section className="surface-card rounded-3xl border border-surface-border p-5 shadow-card sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="max-w-2xl">
          <h2 className="font-display text-lg font-extrabold text-navy-950">Public website availability</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {enabled
              ? "Visitors see the maintenance notice. Admin pages, sign-in, and authentication callbacks remain available."
              : "The public website is currently available to visitors."}
          </p>
        </div>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-surface-border px-4 py-2 text-sm font-extrabold text-navy-950">
          <Checkbox
            role="switch"
            aria-label="Maintenance mode"
            checked={enabled}
            disabled={pending}
            onChange={(event) => change(event.target.checked)}
            className="shrink-0"
          />
          {pending ? "Saving…" : enabled ? "On" : "Off"}
        </label>
      </div>
      {message && <p role="status" className="mt-4 rounded-xl border border-surface-border bg-slate-50 px-4 py-3 text-sm font-bold text-navy-950">{message}</p>}
      <p className="mt-5 rounded-2xl border border-surface-border bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">
        Maintenance message: “Sorry, the website is currently under maintenance. Please check back soon.”
      </p>
    </section>
  );
}
