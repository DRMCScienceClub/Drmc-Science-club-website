import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadFestivals } from "../source";
import { sheetOptions } from "../options";
import { BrandedSheet } from "../sheet";
import { PrintButton } from "./print-button";
import { randomUUID } from "node:crypto";

export default async function Preview({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  await requireRole(["editor","super_admin"],"/admin/registration-sheets");
  const parsed = sheetOptions.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const options = parsed.data;
  const festival = (await loadFestivals()).find(f => f.id === options.festival);
  const event = festival?.segments.find(s => s.slug === options.segment);
  if (!festival || !event) notFound();
  const timestamp = new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Dhaka",dateStyle:"short",timeStyle:"short"}).format(new Date());
  const sheet = {...options,festival:festival.title,event:event.title,reference:randomUUID().slice(0,8).toUpperCase(),timestamp};
  return <main className="sheet-preview overflow-x-auto"><div className="sheet-toolbar mx-auto max-w-3xl space-y-3 p-4"><Link className="underline" href="/admin/registration-sheets">Sheet settings</Link>
    <p>Choose A4 portrait, 100% scale, and turn off browser headers and footers.</p><PrintButton/></div>
    {Array.from({length:options.pages},(_,i) => <BrandedSheet key={i} page={i+1} options={sheet}/>)}</main>;
}
