import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { AdminShell } from "@/app/admin/_components/admin-shell";
import { AdminPageHeader } from "@/app/admin/_components/admin-page-header";
import { AdminInviteForm } from "@/app/admin/_components/admin-invite-form";
import { ConfirmSubmitButton } from "@/app/admin/_components/confirm-submit-button";
import { NotAuthorized } from "@/app/admin/_components/not-authorized";
import {
  removeAdministratorAction,
  revokeAdministratorInvitationAction,
  updateAdminProfileAction,
} from "@/app/admin/actions";
import { requireAdmin } from "@/lib/auth";
import { listAdminProfiles } from "@/lib/cms/admin-repository";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const identity = await requireAdmin("/admin/users");
  if (identity.role !== "super_admin") return <AdminShell identity={identity} active="users"><NotAuthorized /></AdminShell>;
  const profiles = await listAdminProfiles();
  const adminServiceConfigured = isSupabaseAdminConfigured();
  const now = new Date();
  const invitationQuery = adminServiceConfigured
    ? await createSupabaseAdminClient().from("admin_invitations").select("id,email,display_name,role,status,expires_at,created_at").order("created_at", { ascending: false }).limit(100)
    : null;
  const invitations = invitationQuery?.data ?? [];

  return (
    <AdminShell identity={identity} active="users">
      <div className="mx-auto max-w-[1180px]">
        <AdminPageHeader title="Administrators" description="Activate invited Supabase Auth accounts and assign the least privilege required. New accounts are inactive contributors until a super administrator approves them." />
        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <h2 className="font-display text-lg font-extrabold text-navy-950">Invite an administrator</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">The recipient receives a one-time email link, creates their own password, and signs in with the role selected here.</p>
          {!adminServiceConfigured && <p role="alert" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950">Add the server-only SUPABASE_SERVICE_ROLE_KEY environment variable to enable invitations and account removal.</p>}
          <AdminInviteForm configured={adminServiceConfigured} />
        </section>
        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <h2 className="font-display text-lg font-extrabold text-navy-950">Invitations</h2>
          <p className="mt-1 text-sm text-slate-600">Pending links expire automatically. Revoking an invitation prevents this website from accepting it.</p>
          {invitationQuery?.error && <p role="alert" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-950">Invitation records are unavailable. Apply migration 202612120024_admin_invitations.sql in this environment.</p>}
          <div className="mt-4 max-h-[30rem] space-y-3 overflow-auto" tabIndex={invitations.length > 5 ? 0 : undefined}>
            {invitations.length === 0 && <p className="text-sm text-slate-600">No invitations recorded yet.</p>}
            {invitations.map((invitation) => {
              const state = invitation.status === "pending" && new Date(invitation.expires_at) <= now ? "expired" : invitation.status;
              return <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"><div><p className="text-sm font-bold text-navy-950">{invitation.display_name} · {invitation.email}</p><p className="mt-1 text-xs text-slate-600">{invitation.role.replace("_", " ")} · Expires {new Intl.DateTimeFormat("en-BD", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }).format(new Date(invitation.expires_at))}</p></div><div className="flex items-center gap-3"><span className="rounded-full border border-slate-300 px-3 py-1 text-xs font-bold capitalize text-navy-900">{state}</span>{state === "pending" && <form action={revokeAdministratorInvitationAction}><input type="hidden" name="id" value={invitation.id} /><button className="min-h-10 rounded-xl border border-red-300 px-3 text-xs font-bold text-red-800">Revoke</button></form>}</div></div>;
            })}
          </div>
        </section>
        <div className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
          <div className="max-h-[30rem] overflow-auto overscroll-contain" tabIndex={profiles.length > 5 ? 0 : undefined}><table className="w-full min-w-[840px] border-collapse text-left">
            <thead className="sticky top-0 z-10"><tr className="border-b border-slate-200 bg-slate-50 text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-slate-500 shadow-[0_1px_0_rgba(15,23,42,0.06)]"><th className="px-6 py-3.5">Account</th><th className="px-4 py-3.5">Display name</th><th className="px-4 py-3.5">Role</th><th className="px-4 py-3.5">Active</th><th className="px-6 py-3.5 text-right">Save</th><th className="px-6 py-3.5 text-right">Remove</th></tr></thead>
            <tbody>{profiles.map((profile) => (
              <tr key={profile.id} className="border-b border-slate-100 last:border-0"><td className="px-6 py-4"><p className="text-sm font-extrabold text-navy-950">{profile.email}</p><p className="mt-1 text-xs font-semibold text-slate-500">Created {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(new Date(profile.created_at))}</p></td><td colSpan={4} className="p-0"><form action={updateAdminProfileAction} className="grid grid-cols-[minmax(10rem,1fr)_11rem_6rem_7rem] items-center gap-3 px-4 py-4"><input type="hidden" name="id" value={profile.id} /><input name="display_name" defaultValue={profile.display_name} className="min-h-10 rounded-xl border border-slate-300 px-3 text-sm font-semibold" /><Select name="role" defaultValue={profile.role} className="min-h-10 rounded-xl border border-slate-300 px-3 text-sm font-bold"><option value="contributor">Contributor</option><option value="editor">Editor</option><option value="super_admin">Super admin</option></Select><label className="flex items-center gap-2 text-sm font-bold text-slate-700"><Checkbox name="is_active" defaultChecked={profile.is_active} className="shrink-0" /> Active</label><button className="min-h-10 rounded-xl bg-navy-950 px-4 text-sm font-extrabold text-white">Save</button></form></td><td className="px-6 py-4 text-right">{profile.id === identity.id ? <span className="text-xs font-bold text-slate-400">Current account</span> : <form action={removeAdministratorAction}><input type="hidden" name="id" value={profile.id} /><ConfirmSubmitButton message={`Permanently remove ${profile.email} as an administrator? Their sign-in account and profile will be deleted, while their uploaded media and published content will be preserved.`} className="min-h-10 whitespace-nowrap rounded-xl border border-red-200 bg-red-50 px-4 text-xs font-extrabold text-red-800 transition hover:border-red-300 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50">Remove user</ConfirmSubmitButton></form>}</td></tr>
            ))}</tbody>
          </table></div>
        </div>
      </div>
    </AdminShell>
  );
}
