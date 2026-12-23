import Link from "next/link";
import {NumberLookup} from "./lookup";

export const dynamic="force-dynamic";
export default function RegistrationLookup(){
  return <main className="mx-auto max-w-4xl space-y-8 px-4 py-12 sm:px-8">
    <Link href="/festivals" className="font-bold text-science-700 underline">Back to festivals</Link>
    <header><p className="text-sm font-bold uppercase tracking-wider text-teal-700">Festival registration</p><h1 className="mt-2 font-display text-3xl font-extrabold">Find my registration</h1><p className="mt-3">Enter a registration number to view and print its card. No email or sign-in is needed.</p></header>
    <NumberLookup/>
  </main>;
}
