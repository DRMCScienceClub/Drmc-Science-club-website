"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { parseCaCode, segmentScanPath, spotPath } from "@/lib/spot-registration";
import { Select } from "@/components/ui/select";
import { type DeskRecord } from "@/lib/spot-registration";
import { deskAction } from "./actions";
import { mobileCamera, startCamera } from "./camera";

const button =
  "min-h-11 rounded-xl border border-surface-border px-4 py-2 text-sm font-bold disabled:opacity-50";
const primary = button + " bg-science-700 text-white";
type Key = { code: string; manual: boolean };
type Props = { festivals: { id: string; title: string }[]; initialFestival?: string };

function Camera({ finish, accepts }: { finish: (value?: string, error?: string) => void; accepts?: (value: string) => boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [ready, setReady] = useState(false);
  const handler = useRef(finish);
  const validator = useRef(accepts);
  useEffect(() => {
    handler.current = finish;
  }, [finish]);
  useEffect(() => { validator.current = accepts; }, [accepts]);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const stop = startCamera(
      video.current!,
      (code) => handler.current(code),
      (error) => handler.current(undefined, error),
      (value) => validator.current?.(value) ?? true,
    );
    const cancel = () => {
      stop();
      handler.current();
    };
    const hidden = () => {
      if (document.hidden) cancel();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", cancel);
    return () => {
      stop();
      modal.close();
      window.removeEventListener("pagehide", cancel);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={() => finish()}
      aria-label="Scan QR code"
      className="m-auto w-[92vw] max-w-md rounded-2xl bg-surface p-4 text-center text-navy-900 backdrop:bg-black/70"
    >
      <p role="status" className="mb-3 font-bold">
        {ready ? "Centre the QR code in the frame" : "Opening rear camera…"}
      </p>
      <div className="relative">
        <video
          ref={video}
          muted
          playsInline
          autoPlay
          onPlaying={() => setReady(true)}
          className="aspect-square w-full rounded-xl bg-black object-contain"
        />
        <div className="absolute inset-[12%] rounded-xl border-2 border-white shadow-[0_0_0_50vmax_#0003] [clip-path:inset(-15%)]" />
      </div>
      <button type="button" className={button + " mt-4"} onClick={() => finish()}>
        Cancel scan
      </button>
    </dialog>
  );
}

function useMobileCamera() {
  return useSyncExternalStore(
    () => () => {},
    () => mobileCamera(navigator.userAgent, navigator.maxTouchPoints),
    () => false,
  );
}

export function SegmentScanner({ another = false }: { another?: boolean }) {
  const mobile = useMobileCamera();
  const [camera, setCamera] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="space-y-2">
      {mobile ? (
        <button
          type="button"
          className={primary}
          onClick={() => {
            setError("");
            setCamera(true);
          }}
        >
          {another ? "Scan Another Segment" : "Scan Segment QR"}
        </button>
      ) : (
        <p className="text-sm text-slate-600">
          Camera scanning is available on mobile. Select a segment in Spot Registration on desktop.
        </p>
      )}
      {camera && (
        <Camera
          accepts={(value) => !!segmentScanPath(value)}
          finish={(code, message) => {
            setCamera(false);
            if (message) {
              setError(message);
              return;
            }
            if (!code) return;
            const path = segmentScanPath(code);
            if (!path) {
              setError("Use a printed segment QR code from the volunteer registration sheet.");
              return;
            }
            // Start a clean document even when the next scan is for the same event.
            window.location.replace(path);
          }}
        />
      )}
      {error && (
        <p role="alert" className="text-sm font-bold text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function SpotStart({
  festivals,
  initialFestival,
}: {
  festivals: { id: string; slug: string; title: string; segments: { slug: string; title: string }[] }[];
  initialFestival?: string;
}) {
  const [festival, setFestival] = useState(initialFestival ?? "");
  const [segment, setSegment] = useState("");
  const selected = festivals.find((f) => f.id === festival);
  return (
    <section className="space-y-4 rounded-2xl border border-surface-border bg-surface p-4 sm:p-5">
      <h2 className="text-lg font-bold">Register a participant</h2>
      <SegmentScanner />
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
        <label className="min-w-0">
          Festival
          <Select
            value={festival}
            onChange={(e) => {
              setFestival(e.target.value);
              setSegment("");
            }}
          >
            <option value="">Choose a festival</option>
            {festivals.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </Select>
        </label>
        <label className="min-w-0">
          Spot segment
          <Select value={segment} disabled={!selected} onChange={(e) => setSegment(e.target.value)}>
            <option value="">Choose a segment</option>
            {selected?.segments.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.title}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <button
        type="button"
        disabled={!selected || !segment}
        className={button}
        onClick={() => {
          if (selected && segment) window.location.replace(spotPath(selected.slug, segment));
        }}
      >
        Open registration form
      </button>
      {!festivals.length && <p>No published festivals are accepting spot registrations.</p>}
    </section>
  );
}

export function DeskScanner({ festivals, initialFestival }: Props) {
  const [festival, setFestival] = useState(initialFestival || "");
  const mobile = useMobileCamera();
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [record, setRecord] = useState<DeskRecord>(),
    [key, setKey] = useState<Key>();
  const [number, setNumber] = useState("");
  const lock = useRef(false);

  function reset() {
    setKey(undefined);
    setRecord(undefined);
    setNumber("");
    setError("");
  }
  async function run(lookup: Key, action: "lookup" | "confirm") {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    if (action === "lookup") {
      setRecord(undefined);
    }
    try {
      const result = await deskAction({
        festival,
        ...lookup,
        action,
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setKey(lookup);
      setRecord(result.record);
    } catch {
      setError("Could not check this record. Check your connection and look it up again.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  const scan = () => {
    reset();
    if (mobile) setCamera(true);
  };
  const label = "CA ID";
  return (
    <section className="space-y-4 rounded-2xl border border-surface-border bg-surface p-4 sm:p-5">
      <h2 className="text-lg font-bold">Campus Ambassador ID pickup</h2>
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
        <label className="min-w-0">
          Desk festival
          <Select
            value={festival}
            disabled={busy}
            onChange={(e) => {
              reset();
              setFestival(e.target.value);
            }}
          >
            <option value="">Choose a festival</option>
            {festivals.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </Select>
        </label>
        <button className={primary} disabled={!festival || busy || !mobile} onClick={scan}>
          Verify CA QR Code
        </button>
      </div>
      {!mobile && (
        <p className="text-sm text-slate-600">
          Camera scanning is available on mobile devices. Enter the {label} for manual lookup.
        </p>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run({ code: number, manual: true }, "lookup");
        }}
      >
        <label className="min-w-0 flex-1 basis-48">
          {label}
          <input
            required
            maxLength={20}
            value={number}
            disabled={busy}
            onChange={(e) => {
              setNumber(e.target.value);
              setRecord(undefined);
              setError("");
            }}
            className="mt-1 block min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3"
            placeholder="CA-12345678"
          />
        </label>
        <button className={button} disabled={busy || !festival}>
          Look up
        </button>
      </form>
      {camera && (
        <Camera
          finish={(code, message) => {
            setCamera(false);
            if (message) setError(message);
            if (code) void run({ code, manual: false }, "lookup");
          }}
          accepts={(value) => !!parseCaCode(value)}
        />
      )}
      {busy && <p role="status">Checking desk record…</p>}
      {error && (
        <p role="alert" className="font-semibold text-red-700">
          {error}
        </p>
      )}
      {record && key && (
        <article
          className="space-y-3 rounded-xl border border-surface-border p-4 [overflow-wrap:anywhere]"
          aria-live="polite"
        >
          <Image
            unoptimized
            src={"/api/admin/campus-ambassadors/photo/" + record.id}
            alt="Campus Ambassador photo"
            width={144}
            height={144}
            className="rounded-xl"
          />
          <h3 className="text-xl font-bold">{record.name}</h3>
          <p>
            {record.institution} · {record.festival}
          </p>
          <strong className="block font-mono">{record.number}</strong>

          <p>
            {record.status === "verified"
              ? "Verified for ID pickup"
              : record.status === "accepted"
                ? "Email verified · ready for ID pickup"
                : "Not eligible for ID pickup"}
          </p>
          {record.at && (
            <p className="text-sm">
              Recorded {new Date(record.at).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" })} (Dhaka)
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            {record.status === "accepted" && (
              <button disabled={busy} className={primary} onClick={() => run(key, "confirm")}>
                Verify CA for ID pickup
              </button>
            )}
            <button disabled={busy} className={button} onClick={scan}>
              {mobile ? "Scan Next CA" : "Next lookup"}
            </button>
          </div>
        </article>
      )}
    </section>
  );
}
