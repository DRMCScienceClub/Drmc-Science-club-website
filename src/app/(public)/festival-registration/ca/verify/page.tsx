import {notFound} from "next/navigation";
import {CaVerifyForm} from "./verify-form";
import {caReferencePattern} from "@/lib/campus-ambassador";

export const dynamic="force-dynamic";
export const metadata={title:"Verify Campus Ambassador email",robots:{index:false,follow:false}};
export default async function CaVerifyPage({searchParams}:{searchParams:Promise<{ref?:string;token?:string}>}) {
  const {ref,token}=await searchParams;
  if(!ref||!caReferencePattern.test(ref)||!token||!/^[a-f0-9]{64}$/.test(token))notFound();
  return <main className="mx-auto max-w-xl px-4 py-12"><CaVerifyForm reference={ref} token={token}/></main>;
}
