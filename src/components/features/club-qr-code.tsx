import Image from "next/image";
import QRCode from "qrcode";

export async function ClubQrCode({value,label}:{value:string;label:string}) {
  const source=await QRCode.toDataURL(value,{errorCorrectionLevel:"H",margin:4,width:420,color:{dark:"#111111",light:"#FFFFFF"}});
  return <div className="inline-block align-middle">
    <div className="club-qr-frame relative size-52 overflow-hidden border border-[#a9d7e7] bg-white p-1 sm:size-56">
      <div className="size-full bg-white">
        <Image unoptimized src={source} alt={label} width={420} height={420} className="size-full"/>
      </div>
      <span aria-hidden="true" className="absolute z-10 left-1/2 top-1/2 flex h-[25%] w-[32%] -translate-x-1/2 -translate-y-1/2 items-center justify-center bg-white">
        <Image unoptimized src="/images/brand/drmc-science-club-logo.png" alt="" width={48} height={48} className="h-auto max-h-[94%] w-[94%] object-contain"/>
      </span>
    </div>
  </div>;
}
