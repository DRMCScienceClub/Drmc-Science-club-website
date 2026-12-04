"use client";
import {useState} from "react";
export function PrintButton() {
  const [error,setError] = useState("");
  async function print() {
    try {
      await document.fonts.ready;
      await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>(".registration-paper img"), img => img.decode()));
      window.print();
    } catch {setError("A logo could not load. Refresh the preview and try again.");}
  }
  return <><button type="button" className="rounded-lg bg-navy-950 px-4 py-2 font-bold text-white" onClick={print}>Print / Save as PDF</button>{error && <p role="alert">{error}</p>}</>;
}
