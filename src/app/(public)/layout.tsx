import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ScheduledNotificationBar } from "@/components/layout/scheduled-notification-bar";
import { MotionController } from "@/components/ui/motion-controller";
import { MaintenancePage } from "@/components/layout/maintenance-page";
import { getNotifications } from "@/lib/content";
import { isMaintenanceModeEnabled } from "@/lib/content/maintenance-mode";

export const revalidate = 300;
// Published CMS records are read at request time. This keeps public pages live
// while avoiding a build-time dependency on the external Supabase API.
export const dynamic = "force-dynamic";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const maintenanceEnabled = await isMaintenanceModeEnabled();
  if (maintenanceEnabled) return <MaintenancePage />;

  const notices = await getNotifications();

  return (
    <MotionController>
      <div className="site-canvas flex min-h-screen flex-col">
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <SiteHeader />
        <div id="main-content" tabIndex={-1} className="flex-1">{children}</div>
        <SiteFooter />
        <ScheduledNotificationBar notices={notices} />
      </div>
    </MotionController>
  );
}
