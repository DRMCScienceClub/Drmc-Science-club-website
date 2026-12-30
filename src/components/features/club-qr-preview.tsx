"use client";

import {useEffect,useState} from "react";
import Image from "next/image";
import QRCode from "qrcode";

export function ClubQrPreview({value,label}:{value:string;label:string}) {
  const [source,setSource]=useState("");
  useEffect(()=>{
    let active=true;
    void QRCode.toDataURL(value,{errorCorrectionLevel:"H",margin:4,width:420,color:{dark:"#111111",light:"#FFFFFF"}})
      .then(data=>{if(active)setSource(data);});
    return()=>{active=false;};
  },[value]);
  if(!source)return <p role="status" className="text-sm">Preparing your QR code…</p>;
  return <div className="inline-block align-middle">
    <div className="club-qr-frame relative size-52 overflow-hidden border border-[#a9d7e7] bg-white p-1 sm:size-56">
      <div className="size-full bg-white">
        <Image unoptimized src={source} alt={label} width={420} height={420} className="size-full"/>
      </div>
      <span aria-hidden="true" className="absolute z-10 left-1/2 top-1/2 flex size-[38%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white">
        <Image unoptimized src="/images/brand/drmc-science-club-logo.png" alt="" width={80} height={58} className="h-auto max-h-[80%] w-[80%] object-contain"/>
      </span>
    </div>
  </div>;
}
