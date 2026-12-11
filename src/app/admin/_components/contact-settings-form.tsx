"use client";

import { useActionState, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { displayBangladeshMobile, roleContactDefinitions, type PrivateRoleContacts, type RoleContactKey } from "@/lib/content/contact-phones";
import {
  savePublicContactSettingsAction,
  type ContactSettingsFormResult,
} from "@/app/admin/actions";

const initialState: ContactSettingsFormResult = {};
const inputClass = "mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-navy-950 shadow-sm focus:border-science-500 focus:outline-none focus:ring-4 focus:ring-science-100";

type Values = Record<string, string>;

function Field({ name, label, value, type = "text", errors, full = false, help, required = true }: {
  name: string;
  label: string;
  value: string;
  type?: "text" | "email" | "url" | "tel";
  errors?: string[];
  full?: boolean;
  help?: string;
  required?: boolean;
}) {
  return (
    <label className={`text-sm font-extrabold text-navy-900 ${full ? "sm:col-span-2" : ""}`}>
      {label}{required ? <span className="text-red-600"> *</span> : <span className="ml-1 text-xs font-normal text-slate-500">(optional)</span>}
      <input name={name} type={type} defaultValue={value} required={required} aria-invalid={Boolean(errors?.length)} className={inputClass} />
      {help && <span className="mt-1.5 block text-xs font-normal leading-5 text-slate-500">{help}</span>}
      {errors?.map((error) => <span key={error} className="mt-1.5 block text-xs text-red-700">{error}</span>)}
    </label>
  );
}

function RolePhoneEditor({ roleKey, label, initial, errors }: { roleKey: RoleContactKey; label: string; initial: PrivateRoleContacts[RoleContactKey]; errors?: string[] }) {
  const [phone, setPhone] = useState(displayBangladeshMobile(initial.phone));
  const [showPublicly, setShowPublicly] = useState(initial.showPublicly);
  return <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
    <label htmlFor={`${roleKey}Phone`} className="block text-sm font-extrabold text-navy-900">{label} phone <span className="text-xs font-normal text-slate-500">(optional)</span></label>
    <input id={`${roleKey}Phone`} name={`${roleKey}Phone`} type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="01XXXXXXXXX" aria-invalid={Boolean(errors?.length)} className={inputClass} />
    {errors?.map((error) => <p key={error} className="mt-1.5 text-xs text-red-700">{error}</p>)}
    <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-navy-900">
      <Checkbox name={`${roleKey}ShowPublicly`} checked={showPublicly} onChange={(event) => setShowPublicly(event.target.checked)} className="shrink-0" /> Show publicly
    </label>
  </div>;
}

export function ContactSettingsForm({ values, roleContacts }: { values: Values; roleContacts: PrivateRoleContacts }) {
  const [state, action, pending] = useActionState(savePublicContactSettingsAction, initialState);
  return (
    <form action={action} className="mt-7 grid gap-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-7">
        <div className="border-b border-slate-200 pb-4"><h2 className="font-display text-lg font-extrabold text-navy-950">Public identity and location</h2><p className="mt-1 text-xs leading-5 text-slate-500">Shown on the Contact page and in the site footer.</p></div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field name="clubName" label="Club name" value={values.clubName} errors={state.fieldErrors?.clubName} />
          <Field name="institution" label="Institution" value={values.institution} errors={state.fieldErrors?.institution} />
          <Field name="addressLine1" label="Address line 1" value={values.addressLine1} errors={state.fieldErrors?.addressLine1} full help="Use “Academic Building 3, Dhaka Residential Model College” for the club location." />
          <Field name="addressLine2" label="Address line 2" value={values.addressLine2} errors={state.fieldErrors?.addressLine2} />
          <Field name="addressLine3" label="Address line 3" value={values.addressLine3} errors={state.fieldErrors?.addressLine3} />
          <Field name="mapUrl" label="Google Maps URL" value={values.mapUrl} type="url" required={false} errors={state.fieldErrors?.mapUrl} full help="Use a Google Maps location link with a search query to display an embedded map. Short links still work for the external button. Leave blank to link using the address above without showing an embed." />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-7">
        <div className="border-b border-slate-200 pb-4"><h2 className="font-display text-lg font-extrabold text-navy-950">Contact channels</h2><p className="mt-1 text-xs leading-5 text-slate-500">Keep these official, monitored, and suitable for public display.</p></div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field name="email" label="Contact email" value={values.email} type="email" errors={state.fieldErrors?.email} />
          <Field name="officeHours" label="Office hours" value={values.officeHours} errors={state.fieldErrors?.officeHours} full />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-7">
        <div className="border-b border-slate-200 pb-4"><h2 className="font-display text-lg font-extrabold text-navy-950">Role contact numbers</h2><p className="mt-1 text-xs leading-5 text-slate-500">Optional Bangladesh mobile numbers. Each number appears only on the Contact page when its own “Show publicly” box is checked.</p></div>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {roleContactDefinitions.map(({ key, label }) => <RolePhoneEditor key={key} roleKey={key} label={label} initial={roleContacts[key]} errors={state.fieldErrors?.[`${key}Phone`]} />)}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-7">
        <div className="border-b border-slate-200 pb-4"><h2 className="font-display text-lg font-extrabold text-navy-950">Social channels</h2><p className="mt-1 text-xs leading-5 text-slate-500">Used by the homepage social strip, Contact page, and footer.</p></div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field name="facebookUrl" label="Facebook URL" value={values.facebookUrl} type="url" errors={state.fieldErrors?.facebookUrl} />
          <Field name="facebookHandle" label="Facebook handle" value={values.facebookHandle} errors={state.fieldErrors?.facebookHandle} />
          <Field name="instagramUrl" label="Instagram URL" value={values.instagramUrl} type="url" errors={state.fieldErrors?.instagramUrl} />
          <Field name="instagramHandle" label="Instagram handle" value={values.instagramHandle} errors={state.fieldErrors?.instagramHandle} />
        </div>
      </section>

      {state.message && <p role={state.ok ? "status" : "alert"} className={`rounded-xl border px-4 py-3 text-sm font-bold ${state.ok ? "border-teal-200 bg-teal-50 text-teal-900" : "border-red-200 bg-red-50 text-red-900"}`}>{state.message}</p>}
      <button disabled={pending} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-navy-950 px-6 text-sm font-extrabold text-white hover:bg-navy-800 disabled:cursor-wait disabled:bg-slate-400 sm:justify-self-start">{pending ? "Saving…" : "Save and publish contact settings"}</button>
    </form>
  );
}
