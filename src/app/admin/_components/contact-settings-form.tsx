"use client";

import { useActionState, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { roleContactDefinitions, type PrivateRoleContacts, type RoleContactKey } from "@/lib/content/contact-phones";
import { googleMapsPlaceIdsMatch, parseGoogleMapsEmbedUrl, parseGoogleMapsLocation } from "@/lib/content/contact-map";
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
  const [phone, setPhone] = useState(initial.phone);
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

function MapSettingsEditor({ values, errors }: { values: Values; errors?: ContactSettingsFormResult["fieldErrors"] }) {
  const [placeUrl, setPlaceUrl] = useState(values.mapUrl);
  const [embedInput, setEmbedInput] = useState(values.mapEmbedUrl);
  const place = parseGoogleMapsLocation(placeUrl.trim());
  const embed = parseGoogleMapsEmbedUrl(embedInput.trim());
  const match = place && embed ? googleMapsPlaceIdsMatch(placeUrl, embedInput) : null;
  return <div className="sm:col-span-2">
    <div className="grid gap-5 sm:grid-cols-2">
      <label className="min-w-0 text-sm font-extrabold text-navy-900">Google Maps place URL <span className="text-xs font-normal text-slate-500">(optional)</span>
        <input name="mapUrl" type="url" value={placeUrl} onChange={(event) => setPlaceUrl(event.target.value)} aria-invalid={Boolean(errors?.mapUrl?.length)} className={inputClass} />
        <span className="mt-1.5 block text-xs font-normal leading-5 text-slate-500">Copy the DRMC SCIENCE CLUB listing link for the external button.</span>
        {errors?.mapUrl?.map((error) => <span key={error} className="mt-1.5 block text-xs text-red-700">{error}</span>)}
      </label>
      <label className="min-w-0 text-sm font-extrabold text-navy-900">Google Maps embed URL <span className="text-xs font-normal text-slate-500">(optional)</span>
        <input name="mapEmbedUrl" type="url" value={embedInput} onChange={(event) => setEmbedInput(event.target.value)} aria-invalid={Boolean(errors?.mapEmbedUrl?.length)} className={inputClass} />
        <span className="mt-1.5 block text-xs font-normal leading-5 text-slate-500">From the same listing, choose Share → Embed a map and paste only the iframe’s src URL. Clear this field to hide the map.</span>
        {errors?.mapEmbedUrl?.map((error) => <span key={error} className="mt-1.5 block text-xs text-red-700">{error}</span>)}
      </label>
    </div>
    <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
      <p className="text-sm font-extrabold text-navy-950">Location preview <span className="font-normal text-slate-500">— unsaved changes</span></p>
      <p className="mt-1 text-xs leading-5 text-slate-600">Check that the map marker and external link identify the same DRMC SCIENCE CLUB listing before saving.</p>
      {match === false && <p role="alert" className="mt-3 text-sm font-bold text-red-700">These URLs contain different Google Maps place IDs. Copy both from the same listing.</p>}
      {embed && match !== false ? <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white"><iframe title="Unsaved club map preview" src={embed} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" className="block h-56 w-full border-0 sm:h-64" /></div> : <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">Add a valid Google Maps embed URL to preview the map.</p>}
      {place ? <a href={place.link} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center rounded-lg text-sm font-bold text-science-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-600">Preview “Open in Google Maps”</a> : <p className="mt-3 text-sm text-slate-600">Add a valid Google Maps place URL to preview the external link.</p>}
    </div>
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
          <MapSettingsEditor values={values} errors={state.fieldErrors} />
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
