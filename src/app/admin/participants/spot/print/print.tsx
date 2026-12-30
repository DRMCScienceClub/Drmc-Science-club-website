"use client";

export function Print() {
  return (
    <>
      <button
        onClick={() => window.print()}
        className="rounded-xl bg-science-700 px-4 py-3 font-bold text-white"
      >
        Print / Save as PDF
      </button>
      <style>{`
      .qr-sheet {display:grid; grid-template-columns:repeat(2,minmax(0,1fr));gap:4mm;margin:4mm auto;max-width:190mm}
      .qr-ticket {display:flex;align-items:center;justify-content:center;flex-direction:column;gap:2mm;text-align:center;
        padding:4mm;border:1px dashed #7797a5;break-inside:avoid;overflow-wrap:anywhere;font-size:10pt;line-height:1.2;}
      .qr-ticket,.qr-ticket * {background:white!important;color:#102539!important;}
      .qr-ticket>div:first-child {display:flex;align-items:center;gap:2mm;font-weight:bold}
      .qr-ticket h2 {font-size:13pt;font-weight:bold}
      .qr-ticket .club-qr-frame {width:56mm;height:56mm;border:0;padding:0}
      @media screen and (max-width:640px){.qr-sheet{grid-template-columns:minmax(0,1fr)}}
      @page {size:A4 portrait;margin:10mm}
      @media print {
        html, body, .admin-workspace, .admin-workspace main {background:white!important;margin:0!important;padding:0!important;min-height:0!important}
        .qr-sheet {margin:0;grid-auto-rows:134mm;break-after:page}
        .qr-sheet:last-child{break-after:auto}
        .qr-ticket {min-width:0;gap:1mm;font-size:9pt}
        .qr-ticket h2 {font-size:13pt}
        .qr-ticket .club-qr-frame {width:68mm;height:68mm;max-height:68mm;aspect-ratio:1}
        .qr-ticket>div:has(.club-qr-frame) {flex-shrink:0}
      }
    `}</style>
    </>
  );
}
