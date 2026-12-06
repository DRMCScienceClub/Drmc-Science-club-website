"use client";

import {useState} from "react";
import {Icon} from "@/components/ui/icon";
import {logoutAction} from "./logout-action";

export function LogoutButton({mobile=false}:{mobile?:boolean}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  async function logOut(){
    if(busy)return;
    setBusy(true);
    setError("");
    try{
      const result=await logoutAction();
      if(!result.ok){setError(result.message??"Log out failed.");return;}
      try{localStorage.setItem("drmc-admin-logout",String(Date.now()));}catch{/* Other tabs recheck on focus. */}
      window.location.replace("/admin/login");
    }catch{
      setError("Log out could not be completed. Please try again.");
    }finally{setBusy(false);}
  }

  return <div className={mobile?"shrink-0":"w-full"}>
    <button type="button" disabled={busy} onClick={()=>void logOut()}
      className={mobile
        ? "inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm font-bold text-navy-950 disabled:opacity-50"
        : "flex min-h-11 w-full items-center justify-between rounded-xl px-4 text-sm font-bold text-slate-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"}>
      {busy?"Logging out…":"Log out"}<Icon name="arrow-right" className="size-4" />
    </button>
    {error&&<p role="alert" className={mobile?"mt-1 max-w-48 text-xs font-bold text-red-700":"mt-2 text-xs font-bold text-red-300"}>{error}</p>}
  </div>;
}
