import Link from "next/link";
import { Icon } from "@/components/ui/icon";

export type SiteNotice = {
  title: string;
  message: string;
  tone: "info" | "announcement" | "urgent";
  href?: string;
  action?: string;
};

export function NotificationBar({ notice }: { notice: SiteNotice }) {
  const tone = {
    info: { label: "Club notice", accent: "notice-accent-info" },
    announcement: { label: "Announcement", accent: "notice-accent-announcement" },
    urgent: { label: "Important update", accent: "notice-accent-urgent" },
  }[notice.tone];

  return (
    <div className={`notice-card-content ${tone.accent}`}>
      <p className="notice-kind">{tone.label}</p>
      {notice.message && <p className="notice-message">{notice.message}</p>}
      {notice.href && notice.action && (
        <Link href={notice.href} className="notice-action">
          {notice.action}
          <Icon name="arrow-right" className="size-4" />
        </Link>
      )}
    </div>
  );
}
