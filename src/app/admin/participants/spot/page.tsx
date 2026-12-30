import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { feeLabel, spotRules, type SpotSegment } from "@/lib/spot-registration";
import { AdminShell } from "../../_components/admin-shell";
import { AdminSelect } from "../../_components/admin-select";
import { SpotStart } from "../desk/scanner";

const states = [
  ["spot_pending", "Legacy pending"],
  ["registered", "Confirmed"],
  ["cancelled", "Cancelled"],
];
const button = "inline-flex min-h-11 items-center rounded-xl border border-surface-border px-4 font-bold";

export default async function SpotDesk({
  searchParams,
}: {
  searchParams: Promise<{ festival?: string; segment?: string; q?: string; status?: string; limit?: string }>;
}) {
  const identity = await requireRole(["editor", "super_admin"], "/admin/participants/spot");
  const filters = await searchParams;
  const db = await createSupabaseServerClient();
  const { data: rows, error: festivalError } = await db
    .from("festivals")
    .select("id,title,slug,status,published_at,data")
    .order("starts_at", { ascending: false });
  if (festivalError) throw new Error("Unable to load festivals.");
  const now = new Date().getTime();
  const festivals = rows.map((f) => ({
    id: f.id,
    title: f.title,
    slug: f.slug,
    live:
      f.status === "published" &&
      !!f.published_at &&
      Date.parse(f.published_at) <= now &&
      f.data?.status !== "completed",
    segments: (Array.isArray(f.data?.segments) ? f.data.segments : []) as SpotSegment[],
  }));
  const choices = festivals
    .filter((f) => f.live)
    .map(({ id, title, slug, segments }) => ({
      id,
      title,
      slug,
      segments: segments.flatMap((s) => (s.slug && spotRules(s) ? [{ title: s.title, slug: s.slug }] : [])),
    }))
    .filter((f) => f.segments.length);
  const selected = festivals.find((f) => f.id === filters.festival);
  const festivalOptions = festivals.map((f) => ({ value: f.id, label: f.title }));
  const segments = new Map(
    (selected ? [selected] : festivals).flatMap((f) =>
      f.segments.flatMap((s) => (s.slug ? [[s.slug, s.title] as const] : [])),
    ),
  );
  const q = (filters.q ?? "").trim().toUpperCase().slice(0, 20);
  const status = states.find(([key]) => key === filters.status)?.[0];
  const limit = Math.min(1000, Math.max(100, parseInt(filters.limit ?? "", 10) || 100));
  const { data, error } = await db.rpc("spot_desk_overview", {
    p_festival: selected?.id ?? null,
    p_segment: filters.segment || null,
    p_query: q || null,
    p_status: status ?? null,
    p_limit: limit,
  });
  if (error || !data) throw new Error("Unable to load the spot registration desk.");
  const visible: {
    id: string;
    festival_id: string;
    desk_segment: string;
    registration_number: string;
    team_name: string;
    participant_name: string;
    status: string;
    desk_fee: number;
    desk_method: string;
    desk_payment: string;
  }[] = data.entries ?? [];
  const matches = data[status || "total"];
  const names = new Map(festivals.map((f) => [f.id, f.title]));
  return (
    <AdminShell identity={identity} active="participants">
      <div className="space-y-5">
        <Link href="/admin/participants" className="font-bold underline">
          Back to participants
        </Link>
        <h1 className="text-3xl font-bold">Spot Registration</h1>
        <SpotStart key={selected?.id} initialFestival={selected?.id} festivals={choices} />
        <form action="/admin/participants/spot/print" className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-52">
            Print preview · festival
            <AdminSelect
              name="festival"
              label="Print festival"
              defaultValue={selected?.id}
              options={[{ value: "", label: "Choose a festival" }, ...festivalOptions]}
            />
          </div>
          <button disabled={!festivals.length} className={button}>
            Print All Segment QR Codes
          </button>
        </form>
        <h2 className="text-xl font-bold">Desk registrations</h2>
        <form className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="min-w-0">
            Festival
            <AdminSelect
              name="festival"
              label="Filter festival"
              defaultValue={selected?.id}
              options={[{ value: "", label: "All festivals" }, ...festivalOptions]}
            />
          </label>
          <label className="min-w-0">
            Segment
            <AdminSelect
              name="segment"
              label="Segment"
              defaultValue={filters.segment}
              options={[
                { value: "", label: "All segments" },
                ...[...segments].map(([value, label]) => ({ value, label })),
              ]}
            />
          </label>
          <label>
            Status
            <AdminSelect
              name="status"
              label="Status"
              defaultValue={status}
              options={[
                { value: "", label: "All statuses" },
                ...states.map(([value, label]) => ({ value, label })),
              ]}
            />
          </label>
          <label>
            Registration ID
            <input
              name="q"
              className="block min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3"
              defaultValue={q}
              maxLength={20}
            />
          </label>
          <button className={button}>Filter</button>
        </form>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[["", "Total"], ...states].map(([key, label]) => (
            <div key={label} className="rounded-xl border border-surface-border bg-surface p-4">
              {label}
              <strong className="block text-2xl">{data[key || "total"]}</strong>
            </div>
          ))}
        </div>
        <p className="text-sm">
          Counts include one entry per team or individual across all statuses in this search.
        </p>
        {!visible.length && <p>No matching spot registrations.</p>}
        <ul className="divide-y divide-surface-border">
          {visible.map((r) => (
            <li key={r.id} className="grid gap-2 py-4 [overflow-wrap:anywhere] sm:grid-cols-3">
              <div>
                <strong>{r.team_name || r.participant_name}</strong>
                <p className="font-mono">{r.registration_number}</p>
              </div>
              <div>
                {r.desk_segment}
                <p className="text-sm">{names.get(r.festival_id)}</p>
              </div>
              <div>
                <strong>{states.find(([key]) => key === r.status)?.[1]}</strong>
                <p>
                  {feeLabel(r.desk_fee)} {r.desk_fee > 0 && " · " + r.desk_payment} {r.desk_method}
                </p>
              </div>
            </li>
          ))}
        </ul>
        {matches > visible.length &&
          (limit < 1000 ? (
            <Link
              className={button}
              scroll={false}
              href={{ pathname: "/admin/participants/spot", query: { ...filters, limit: limit + 100 } }}
            >
              Show more registrations
            </Link>
          ) : (
            <p>Showing the latest 1,000 entries. Filter by festival, segment or ID to narrow your search.</p>
          ))}
      </div>
    </AdminShell>
  );
}
