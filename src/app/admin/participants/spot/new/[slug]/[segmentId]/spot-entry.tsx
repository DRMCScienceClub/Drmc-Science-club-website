"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";
import { RegistrationForm } from "@/app/(public)/festivals/[slug]/registration-form";
import { SegmentScanner } from "../../../../desk/scanner";
import { feeLabel, type SpotReceipt } from "@/lib/spot-registration";
import {RegistrationCardContent,type RegistrationCardData} from "@/components/features/registration-card";

export function SpotEntry({
  form,
  instructions,
}: {
  form: ComponentProps<typeof RegistrationForm>;
  instructions?: string;
}) {
  const [receipt, setReceipt] = useState<SpotReceipt>();
  const [cards,setCards]=useState<RegistrationCardData[]>([]);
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
          onSpotSuccess={(r,confirmedCards) => {
            setReceipt(r);
            setCards(confirmedCards);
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
      <p>Each participant has a separate registration number and card. Keep the number for check-in, or use Find my registration later to view and print the card.</p>
      <ul className="space-y-3">
        {receipt.members.map((m) => (
          <li key={m.number} className="rounded-xl border border-surface-border p-3">
            <p>
              {m.name} · {m.category}
            </p>
            <strong className="block select-all font-mono text-2xl">{m.number}</strong>
            <Link className="mt-2 inline-block min-h-11 content-center font-bold text-science-700 underline" href={`/festival-registration/card/${encodeURIComponent(m.number)}`}>Open and print this participant’s card</Link>
          </li>
        ))}
      </ul>
      {cards.map((card,index)=><details key={card.number} open={index===0} className="rounded-xl border border-surface-border p-3">
        <summary className="cursor-pointer font-bold">{card.members[0]?.name} · {card.number} · ID card</summary>
        <div className="mt-4"><RegistrationCardContent card={card}/></div>
      </details>)}
      <button
        className="min-h-11 rounded-xl bg-science-700 px-4 py-2 font-bold text-white"
        type="button"
        onClick={() => {
          setReceipt(undefined);
          setCards([]);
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
