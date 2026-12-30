import Image from "next/image";
import QRCode from "qrcode";

export async function ClubQrCode({value,label}:{value:string;label:string}) {
  const source=await QRCode.toDataURL(value,{errorCorrectionLevel:"H",margin:4,width:420,color:{dark:"#111111",light:"#FFFFFF"}});
  return <div className="inline-block align-middle">
    <div className="club-qr-frame relative size-52 overflow-hidden border border-[#a9d7e7] bg-white p-1 sm:size-56">
      <div className="size-full bg-white">
        <Image loading="eager" unoptimized src={source} alt={label} width={420} height={420} className="size-full"/>
      </div>
      <span aria-hidden="true" className="absolute z-10 left-1/2 top-1/2 flex size-[23%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white">
        <Image loading="eager" unoptimized src="/images/brand/drmc-science-club-logo.png" alt="" width={80} height={58} className="h-auto max-h-[80%] w-[80%] object-contain"/>
      </span>
    </div>
  </div>;
}
