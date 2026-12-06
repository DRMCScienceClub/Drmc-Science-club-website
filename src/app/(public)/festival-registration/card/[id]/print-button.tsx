"use client";
export function PrintButton(){return <button type="button" className="rounded-xl bg-navy-950 px-5 py-3 font-bold text-white print:hidden" onClick={()=>window.print()}>Print / Save as PDF</button>}
