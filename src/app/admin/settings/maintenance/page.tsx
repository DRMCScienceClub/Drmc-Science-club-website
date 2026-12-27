import { AdminPageHeader } from "@/app/admin/_components/admin-page-header";
import { AdminShell } from "@/app/admin/_components/admin-shell";
import { MaintenanceToggle } from "@/app/admin/settings/maintenance/maintenance-toggle";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MaintenanceSettingsPage() {
  const identity = await requireRole(["super_admin", "editor"], "/admin/settings/maintenance");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("site_settings").select("value").eq("key", "maintenance_mode").maybeSingle();
  const value = data?.value as { enabled?: unknown } | null;
  const settingUnavailable = Boolean(error || !data);
  const enabled = value?.enabled === true;

  return (
    <AdminShell identity={identity} active="maintenance">
      <div className="mx-auto max-w-[1080px] space-y-7">
        <AdminPageHeader eyebrow="Website settings" title="Maintenance mode" description="Temporarily pause public pages while keeping administrator sign-in and the dashboard available." />
        {settingUnavailable ? (
          <section role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-5 text-sm font-semibold text-red-900">
            The saved maintenance setting could not be loaded. No changes have been made. Check that the maintenance migration is applied, then reload this page.
          </section>
        ) : (
          <MaintenanceToggle initialEnabled={enabled} />
        )}
      </div>
    </AdminShell>
  );
}
