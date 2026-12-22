import { InvitationAction, ResendInvitationAction, UserAction } from "@/app/admin/users/user-actions";
import { AdminShell } from "@/app/admin/_components/admin-shell";
import { AdminPageHeader } from "@/app/admin/_components/admin-page-header";
import { AdminInviteForm } from "@/app/admin/_components/admin-invite-form";
import { NotAuthorized } from "@/app/admin/_components/not-authorized";
import { requireAdmin } from "@/lib/auth";
import { listAdminProfiles } from "@/lib/cms/admin-repository";
import { visibleAdministratorProfiles } from "@/lib/auth/admin-account-list";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const identity = await requireAdmin("/admin/users");
  if (identity.role !== "super_admin" && identity.role !== "executive_admin") return <AdminShell identity={identity} active="users"><NotAuthorized /></AdminShell>;
  const adminServiceConfigured = isSupabaseAdminConfigured();
  const profiles = identity.role === "executive_admin"
    ? adminServiceConfigured ? await listAdminProfiles(createSupabaseAdminClient()) : []
    : await listAdminProfiles();
  const now = new Date();
  const invitationQuery = adminServiceConfigured
    ? await createSupabaseAdminClient().from("admin_invitations").select("id,auth_user_id,email,display_name,role,status,expires_at,created_at").order("created_at", { ascending: false })
    : null;
  const invitations = invitationQuery?.data ?? [];
  const accountProfiles = invitationQuery?.error || !adminServiceConfigured
    ? profiles.filter((profile) => profile.is_active)
    : visibleAdministratorProfiles(profiles, invitations);

  return (
    <AdminShell identity={identity} active="users">
      <div className="mx-auto max-w-[1180px]">
        <AdminPageHeader title="Administrators" description="Invite website editors and manage accounts after they accept their invitation. Pending Auth users cannot access the admin panel." />
        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <h2 className="font-display text-lg font-extrabold text-navy-950">Invite an administrator</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">The recipient receives a one-time email link, creates their own password, and signs in with the role selected here.</p>
          {!adminServiceConfigured && <p role="alert" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950">Add the server-only SUPABASE_SERVICE_ROLE_KEY environment variable to enable invitations and account removal.</p>}
          <AdminInviteForm configured={adminServiceConfigured} canInviteSuper={identity.role === "super_admin"} />
        </section>
        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <h2 className="font-display text-lg font-extrabold text-navy-950">Pending invitations and history</h2>
          <p className="mt-1 text-sm text-slate-600">Pending links expire automatically. Revoking an invitation prevents this website from accepting it.</p>
          {invitationQuery?.error && <p role="alert" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-950">Invitation records are unavailable. Apply migration 202612120024_admin_invitations.sql in this environment.</p>}
          <div className="mt-4 max-h-[30rem] space-y-3 overflow-auto [scrollbar-gutter:stable]" tabIndex={invitations.length > 5 ? 0 : undefined}>
            {invitations.length === 0 && <p className="text-sm text-slate-600">No invitations recorded yet.</p>}
            {invitations.map((invitation) => {
              const state = invitation.status === "pending" && new Date(invitation.expires_at) <= now ? "expired" : invitation.status;
              return <div key={invitation.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="break-words text-sm font-bold text-navy-950">{invitation.display_name} · {invitation.email}</p><p className="mt-1 text-xs text-slate-600">{invitation.role.replace("_", " ")} · Expires {new Intl.DateTimeFormat("en-BD", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }).format(new Date(invitation.expires_at))}</p></div><div className="flex flex-wrap items-center gap-3"><span className={`inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-bold capitalize ${state === "pending" ? "border-amber-300 bg-amber-50 text-amber-950" : state === "accepted" ? "border-teal-300 bg-teal-50 text-teal-900" : "border-slate-300 bg-slate-100 text-slate-700"}`}>{state}</span>{state === "pending" && (identity.role === "super_admin" || invitation.role !== "super_admin") && <InvitationAction id={invitation.id} />}{state !== "accepted" && state !== "superseded" && (identity.role === "super_admin" || invitation.role !== "super_admin") && <ResendInvitationAction invitation={invitation} />}</div></div>;
            })}
          </div>
        </section>
        <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"><h2 className="border-b border-slate-200 bg-slate-50 px-5 py-4 font-display text-lg font-extrabold text-navy-950">Administrator accounts</h2><div className="max-h-[35rem] overflow-y-auto overscroll-contain [scrollbar-gutter:stable]" tabIndex={accountProfiles.length > 5 ? 0 : undefined}>{accountProfiles.map((profile) => <UserAction key={profile.id} profile={profile} currentId={identity.id} canManageSuper={identity.role === "super_admin"} />)}</div></section>
      </div>
    </AdminShell>
  );
}
