"use client";

import {useCallback,useEffect,useRef,useState} from "react";

export function AdminSessionGuard({children}:{children:React.ReactNode}){
  // The server already authorized this page. Routine rechecks should not hide it.
  const [state,setState]=useState<"checking"|"ready"|"unavailable">("ready");
  const sequence=useRef(0);
  const check=useCallback(async(blocking=false)=>{
    const current=++sequence.current;
    try{
      const response=await fetch("/api/admin/session",{cache:"no-store",credentials:"same-origin"});
      if(current!==sequence.current)return;
      if(response.status===401||response.status===403){
        setState("checking");
        window.location.replace(response.status===403?"/admin/login?access=denied":"/admin/login");
        return;
      }
      if(response.ok){
        document.documentElement.style.visibility="";
        setState("ready");
      }else if(blocking){
        document.documentElement.style.visibility="";
        setState("unavailable");
      }
    }catch{
      if(current!==sequence.current)return;
      if(blocking){
        document.documentElement.style.visibility="";
        setState("unavailable");
      }
    }
  },[]);

  useEffect(()=>{
    queueMicrotask(()=>{void check();});
    const restored=(event:PageTransitionEvent)=>{if(event.persisted){setState("checking");void check(true);}};
    const leaving=()=>{document.documentElement.style.visibility="hidden";};
    const visible=()=>{if(document.visibilityState==="visible")void check();};
    const focused=()=>{void check();};
    const changed=(event:StorageEvent)=>{if(event.key==="drmc-admin-logout"){
      setState("checking");window.location.replace("/admin/login");
    }};
    window.addEventListener("pageshow",restored);
    window.addEventListener("pagehide",leaving);
    window.addEventListener("focus",focused);
    window.addEventListener("storage",changed);
    document.addEventListener("visibilitychange",visible);
    const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void check();},30_000);
    return()=>{
      window.removeEventListener("pageshow",restored);
      window.removeEventListener("pagehide",leaving);
      window.removeEventListener("focus",focused);
      window.removeEventListener("storage",changed);
      document.removeEventListener("visibilitychange",visible);
      window.clearInterval(timer);
    };
  },[check]);

  if(state!=="ready")return <div className="grid min-h-screen place-items-center bg-[#f3f6f9] p-6 text-center text-navy-950">
    {state==="checking"?<p role="status">Checking administrator session…</p>:
      <div role="alert" className="space-y-4"><p>Could not verify your administrator session.</p><button type="button" onClick={()=>{setState("checking");void check(true);}} className="rounded-xl bg-navy-950 px-5 py-3 font-bold text-white">Try again</button></div>}
  </div>;
  return <>{children}</>;
}
