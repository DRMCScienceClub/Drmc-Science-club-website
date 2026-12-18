"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { NotificationBar } from "@/components/layout/notification-bar";
import { Icon } from "@/components/ui/icon";
import type { Notice } from "@/types/content";

const acknowledgedStorageKey = "drmcsc-acknowledged-notices";

function activeNotices(notices: readonly Notice[], now: number) {
  return notices.filter((notice) => {
    const start = Date.parse(notice.startsAt);
    const end = Date.parse(notice.endsAt);
    return Number.isFinite(start) && Number.isFinite(end) && now >= start && now <= end;
  });
}

function noticeKey(notice: Notice) {
  return `${notice.id}:${notice.updatedAt ?? notice.startsAt}`;
}

function readKeys(storage: Storage, key: string): string[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeKeys(storage: Storage, key: string, keys: string[]) {
  try {
    storage.setItem(key, JSON.stringify(keys.slice(-100)));
  } catch {
    // Storage can be disabled. The widget still works for this page visit.
  }
}

export function ScheduledNotificationBar({ notices }: { notices: readonly Notice[] }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const interval = window.setInterval(refresh, 300_000);
    return () => window.clearInterval(interval);
  }, [router]);
  const subscribe = useCallback((onChange: () => void) => {
    const interval = window.setInterval(onChange, 30_000);
    return () => window.clearInterval(interval);
  }, []);
  const getSnapshot = useCallback(() => activeNotices(notices, Date.now()).map(noticeKey).join("|"), [notices]);
  const activeKeys = useSyncExternalStore(subscribe, getSnapshot, () => "");
  const active = activeKeys ? activeKeys.split("|").map((key) => notices.find((notice) => noticeKey(notice) === key)).filter((notice): notice is Notice => Boolean(notice)) : [];
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [ready, setReady] = useState(false);
  const [ring, setRing] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const current = activeKeys ? activeKeys.split("|").map((key) => notices.find((notice) => noticeKey(notice) === key)).filter((notice): notice is Notice => Boolean(notice)) : [];
      if (!current.length) { setReady(true); return; }
      const acknowledged = readKeys(window.localStorage, acknowledgedStorageKey);
      setRing(current.some((notice) => !acknowledged.includes(noticeKey(notice))));
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [activeKeys, notices]);

  useEffect(() => {
    if (!closing) return;
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 220;
    const timeout = window.setTimeout(() => { setOpen(false); setClosing(false); }, delay);
    return () => window.clearTimeout(timeout);
  }, [closing]);

  if (!ready || !active.length) return null;
  const currentIndex = Math.min(index, active.length - 1);
  const current = active[currentIndex];

  function close() {
    setClosing(true);
  }

  function acknowledgeBell() {
    const acknowledged = readKeys(window.localStorage, acknowledgedStorageKey);
    writeKeys(window.localStorage, acknowledgedStorageKey, [...new Set([...acknowledged, ...active.map(noticeKey)])]);
    setRing(false);
  }

  return (
    <aside className="notice-widget" aria-label="Club notifications">
      {open ? (
        <div className={`notice-card ${closing ? "is-closing" : ""}`} role="region" aria-label={`Club notification ${currentIndex + 1} of ${active.length}`}>
          <div className="notice-card-top">
            <span className="notice-icon" aria-hidden="true"><Icon name="bell" className="size-6" strokeWidth={1.6} /></span>
            <h2 className="notice-title" title={current.title}>{current.title}</h2>
            {active.length > 1 && <span className="notice-count">{currentIndex + 1} of {active.length}</span>}
            <button type="button" className="notice-close" aria-label="Close notification" disabled={closing} onClick={close}><Icon name="close" className="size-5" /></button>
          </div>
          <NotificationBar notice={{ title: current.title, message: current.message, tone: current.tone, href: current.link?.href, action: current.link?.label }} />
          {active.length > 1 && (
            <div className="notice-pagination">
              <button type="button" onClick={() => { setIndex((currentIndex - 1 + active.length) % active.length); setRing(false); }} aria-label="Previous notification"><Icon name="arrow-left" className="size-4" /> Previous</button>
              <button type="button" onClick={() => { setIndex((currentIndex + 1) % active.length); setRing(false); }} aria-label="Next notification">Next <Icon name="arrow-right" className="size-4" /></button>
            </div>
          )}
        </div>
      ) : (
        <button type="button" className={`notice-bell-button ${ring ? "notice-ring-until-clicked" : ""}`} aria-label={`Open club notifications (${active.length})`} onClick={() => { acknowledgeBell(); setIndex(0); setOpen(true); }}>
          <Icon name="bell" className="size-6" strokeWidth={1.6} />
          {active.length > 1 && <span className="notice-bell-count">{active.length}</span>}
        </button>
      )}
    </aside>
  );
}
