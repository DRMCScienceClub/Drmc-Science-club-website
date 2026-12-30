import {notFound,redirect} from "next/navigation";

export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:false}};
export default async function QrDestination({params}:{params:Promise<{reference:string}>}) {
  const {reference}=await params;
  if(/^CA-(?:[0-9]{8}|[A-F0-9]{12})$/.test(reference)) redirect(`/festival-registration/ca/${reference}`);
  if(/^[A-Z0-9]{10,20}$/.test(reference)) redirect(`/festival-registration/card/${reference}`);
  notFound();
}
