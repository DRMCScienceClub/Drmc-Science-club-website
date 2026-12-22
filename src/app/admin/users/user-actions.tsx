"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { removeAdministratorAction, resendAdministratorInvitationAction, revokeAdministratorInvitationAction, updateAdminProfileAction } from "@/app/admin/actions";

const actionClass = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl px-4 text-sm font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-500 disabled:cursor-wait disabled:opacity-60";

function useAdminAction() {
  const router = useRouter();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  async function run(action: (data: FormData) => Promise<void>, data: FormData, success: string) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      await action(data);
      setFeedback({ ok: true, text: success });
      router.refresh();
    } catch {
      setFeedback({ ok: false, text: "This action could not be completed. Please try again or contact a super administrator." });
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return { busy, feedback, run };
}

function Feedback({ value }: { value: { ok: boolean; text: string } | null }) {
  if (!value) return null;
  return <p role={value.ok ? "status" : "alert"} className={`mt-2 text-sm font-semibold ${value.ok ? "text-teal-700" : "text-red-700"}`}>{value.text}</p>;
}

export function InvitationAction({ id }: { id: string }) {
  const { busy, feedback, run } = useAdminAction();
  return <div className="min-w-0"><form aria-busy={busy} onSubmit={(event) => { event.preventDefault(); void run(revokeAdministratorInvitationAction, new FormData(event.currentTarget), "Invitation revoked."); }}><input type="hidden" name="id" value={id} /><button type="submit" disabled={busy} className={`${actionClass} border border-red-300 bg-red-50 text-red-800 hover:bg-red-100 active:bg-red-200`}>{busy ? "Revoking…" : "Revoke"}</button></form><Feedback value={feedback} /></div>;
}

export function ResendInvitationAction({ invitation }: { invitation: { id: string; email: string; display_name: string; role: string } }) {
  const { busy, feedback, run } = useAdminAction();
  return <div className="min-w-0"><form aria-busy={busy} onSubmit={(event) => { event.preventDefault(); void run(resendAdministratorInvitationAction, new FormData(event.currentTarget), "A fresh invitation was sent. The older link is no longer valid."); }}>
    <input type="hidden" name="resend_id" value={invitation.id} />
    <input type="hidden" name="email" value={invitation.email} />
    <input type="hidden" name="display_name" value={invitation.display_name} />
    <input type="hidden" name="role" value={invitation.role} />
    <button type="submit" disabled={busy} className={`${actionClass} border border-science-300 bg-science-50 text-science-800 hover:bg-science-100 active:bg-science-200`}>{busy ? "Sending…" : "Resend invitation"}</button>
  </form><Feedback value={feedback} /></div>;
}

export function UserAction({ profile, currentId, canManageSuper }: { profile: { id: string; email: string; display_name: string; role: string; is_active: boolean; created_at: string }; currentId: string; canManageSuper: boolean }) {
  const save = useAdminAction();
  const remove = useAdminAction();
  const isCurrent = profile.id === currentId;
  const protectedSuper = profile.role === "super_admin" && !canManageSuper;
  return <article className="grid min-w-0 gap-4 border-b border-slate-200 p-4 last:border-b-0 sm:p-5 xl:grid-cols-[minmax(12rem,1.2fr)_minmax(0,3fr)_9rem] xl:items-end">
    <div className="min-w-0"><p className="break-words text-sm font-extrabold text-navy-950">{profile.email}</p><p className="mt-1 text-xs font-semibold text-slate-500">Created {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(new Date(profile.created_at))}</p></div>
    <form aria-busy={save.busy} className="grid min-w-0 gap-3 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,1fr)_minmax(9rem,11rem)_6rem_5rem]" onSubmit={(event) => { event.preventDefault(); void save.run(updateAdminProfileAction, new FormData(event.currentTarget), "Administrator saved."); }}>
      <input type="hidden" name="id" value={profile.id} />
      <label className="grid min-w-0 gap-1 text-xs font-bold text-slate-600">Display name<input name="display_name" defaultValue={profile.display_name} disabled={protectedSuper} className="min-h-11 min-w-0 rounded-xl border border-slate-300 px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-science-500" /></label>
      <label className="grid min-w-0 gap-1 text-xs font-bold text-slate-600">Role<Select name="role" defaultValue={profile.role} disabled={protectedSuper} className="min-h-11 min-w-0 rounded-xl border border-slate-300 px-3 text-sm font-bold"><option value="editor">Editor</option><option value="executive_admin">Executive admin</option>{canManageSuper && <option value="super_admin">Super admin</option>}{protectedSuper && <option value="super_admin">Super admin</option>}</Select></label>
      <label className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-slate-700"><Checkbox name="is_active" defaultChecked={profile.is_active} disabled={protectedSuper} className="shrink-0" /> Active</label>
      <button type="submit" disabled={protectedSuper || save.busy || remove.busy} className={`${actionClass} bg-navy-950 text-white hover:bg-navy-800 active:bg-navy-700`}>{save.busy ? "Saving…" : "Save"}</button>
      {save.feedback && <div className="sm:col-span-2 xl:col-span-4"><Feedback value={save.feedback} /></div>}
    </form>
    <div className="flex min-h-11 min-w-0 items-center xl:pb-0.5">{isCurrent ? <span className="text-xs font-bold text-slate-500">Current account</span> : !canManageSuper ? <span className="text-xs font-bold text-slate-500">Super admin removal only</span> : <div className="w-full"><form aria-busy={remove.busy} onSubmit={(event) => { event.preventDefault(); if (!window.confirm(`Permanently remove ${profile.email} as an administrator? Their sign-in account and profile will be deleted, while their uploaded media and published content will be preserved.`)) return; void remove.run(removeAdministratorAction, new FormData(event.currentTarget), "Administrator removed."); }}><input type="hidden" name="id" value={profile.id} /><button type="submit" disabled={remove.busy || save.busy} className={`${actionClass} w-full whitespace-nowrap border border-red-200 bg-red-50 text-red-800 hover:border-red-300 hover:bg-red-100 active:bg-red-200`}>{remove.busy ? "Removing…" : "Remove user"}</button></form><Feedback value={remove.feedback} /></div>}</div>
  </article>;
}
