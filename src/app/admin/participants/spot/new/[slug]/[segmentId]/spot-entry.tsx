"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";
import { RegistrationForm } from "@/app/(public)/festivals/[slug]/registration-form";
import { SegmentScanner } from "../../../../desk/scanner";
import { feeLabel, type SpotReceipt } from "@/lib/spot-registration";

export function SpotEntry({
  form,
  instructions,
}: {
  form: ComponentProps<typeof RegistrationForm>;
  instructions?: string;
}) {
  const [receipt, setReceipt] = useState<SpotReceipt>();
  if (!receipt)
    return (
      <>
        {instructions && (
          <details className="rounded-xl border border-surface-border p-3">
            <summary className="cursor-pointer font-bold">Event instructions</summary>
            <p className="mt-2 whitespace-pre-line">{instructions}</p>
          </details>
        )}
        <p className="text-sm">Enter your details, then return the phone to the volunteer for submission.</p>
        <RegistrationForm
          {...form}
          onSpotSuccess={(r) => {
            setReceipt(r);
            window.scrollTo(0, 0);
          }}
        />
      </>
    );
  return (
    <section className="space-y-5 rounded-2xl border border-surface-border bg-surface p-5">
      <h2 role="status" className="text-xl font-bold text-teal-700">
        Registration confirmed
      </h2>
      {receipt.team && <p className="font-bold">{receipt.team}</p>}
      {receipt.payment === "paid" && <p>Payment received · {feeLabel(receipt.fee)}</p>}
      <p>Note your registration ID. No card is required.</p>
      <ul className="space-y-3">
        {receipt.members.map((m) => (
          <li key={m.number} className="rounded-xl border border-surface-border p-3">
            <p>
              {m.name} · {m.category}
            </p>
            <strong className="select-all font-mono text-xl">{m.number}</strong>
          </li>
        ))}
      </ul>
      <button
        className="min-h-11 rounded-xl bg-science-700 px-4 py-2 font-bold text-white"
        type="button"
        onClick={() => {
          setReceipt(undefined);
          window.scrollTo(0, 0);
        }}
      >
        Register Another Participant
      </button>
      <SegmentScanner another />
      <Link prefetch={false} href="/admin/participants/spot" className="inline-block min-h-11 py-2 font-bold underline">
        Return to spot registration
      </Link>
    </section>
  );
}
