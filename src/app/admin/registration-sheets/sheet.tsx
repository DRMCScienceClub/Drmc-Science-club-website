"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import "./sheet.css";

type SheetProps = {
  festival: string; event: string; category: string; session: string; venue: string;
  pages: number; rows: number; start: number; reference: string; timestamp: string;
  showCategory?: boolean; total?: number;
};
type FilledRow = { id: string; name: string; team: string; institution: string; grade: string; category: string; festival?: string; event?: string };

function ClubHeading() {
  return <header className="sheet-brand-heading">
    <Image unoptimized loading="eager" src="/images/brand/drmc-college-crest.png" alt="DRMC crest" width={110} height={103} />
    <div><strong>Dhaka Residential Model College</strong><small>Mohammadpur, Dhaka-1207</small><b>DRMC SCIENCE CLUB</b></div>
    <Image unoptimized loading="eager" src="/images/brand/drmc-science-club-logo.png" alt="DRMC Science Club" width={120} height={90} />
  </header>;
}

function FirstPageHeading({ options: o, count }: { options: SheetProps; count: number }) {
  return <div className="roster-first-heading">
    <ClubHeading />
    <section className="sheet-title"><h1>{o.festival}</h1><h2>{o.event}</h2><p>Participant Check-in List</p></section>
    <dl>{[["Category", o.category], ["Date / Session", o.session], ["Venue", o.venue], ["Registered", `${count} participant${count === 1 ? "" : "s"}`]].filter(([label, value]) => value || label === "Registered").map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </div>;
}

function ContinuationHeading({ options: o }: { options: SheetProps }) {
  return <div className="roster-continuation-heading">
    <strong>{o.festival}</strong>
    <span>{o.event}</span>
    {o.category && <span>{o.category}</span>}
  </div>;
}

function RowsTable({ entries, start, options: o }: { entries: FilledRow[]; start: number; options: SheetProps }) {
  const grouped = o.festival === "Selected festivals" || o.event === "Selected segments" || o.category === "See entries";
  return <table className="roster-table"><colgroup>{[5, 19, 29, 22, 9, 7, 9].map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>
    <thead><tr>{["SL", "Registration No.", "Participant / Team", "Institution", "Class", "Present", "Remarks"].map(label => <th key={label}>{label}</th>)}</tr></thead>
    <tbody>{entries.map((entry, index) => {
      const previous = entries[index - 1];
      const group = grouped && (!previous || entry.festival !== previous.festival || entry.event !== previous.event || entry.category !== previous.category);
      return <tr key={entry.id} className={group ? "sheet-group-start" : undefined}>
        <td>{start + index}</td><td className="registration-number">{entry.id}</td>
        <td className="participant-cell">{entry.name}{entry.team && <small className="team-name">Team: {entry.team}</small>}{group && <small className="sheet-group-label">{[entry.festival, entry.event, entry.category].filter(Boolean).join(" · ")}</small>}</td>
        <td>{entry.institution}</td><td>{entry.grade}</td><td><span className="attendance-box" /></td><td />
      </tr>;
    })}</tbody>
  </table>;
}

function RosterPages({ options, entries }: { options: SheetProps; entries: FilledRow[] }) {
  const [pages, setPages] = useState<FilledRow[][]>([entries]);
  const measurementRef = useRef<HTMLDivElement>(null);
  const firstHeadingRef = useRef<HTMLDivElement>(null);
  const continuationHeadingRef = useRef<HTMLDivElement>(null);
  const tableHeadRef = useRef<HTMLTableRowElement>(null);
  const rowRefs = useRef<Array<HTMLTableRowElement | null>>([]);
  const grouped = options.festival === "Selected festivals" || options.event === "Selected segments" || options.category === "See entries";

  useLayoutEffect(() => {
    const measure = () => {
      const measureRoot = measurementRef.current;
      const firstHeading = firstHeadingRef.current;
      const continuationHeading = continuationHeadingRef.current;
      const tableHead = tableHeadRef.current;
      if (!measureRoot || !firstHeading || !continuationHeading || !tableHead) return;

      const pxPerMm = 96 / 25.4;
      const contentHeightMm = 297 - 9 - 17;
      const headerHeightMm = tableHead.getBoundingClientRect().height / pxPerMm;
      const firstCapacity = contentHeightMm - firstHeading.getBoundingClientRect().height / pxPerMm - headerHeightMm - 2;
      const continuationCapacity = contentHeightMm - continuationHeading.getBoundingClientRect().height / pxPerMm - headerHeightMm - 2;
      const heights = entries.map((_, index) => (rowRefs.current[index]?.getBoundingClientRect().height ?? 0) / pxPerMm);

      const packed: FilledRow[][] = [];
      let current: FilledRow[] = [];
      let used = 0;
      let capacity = firstCapacity;
      entries.forEach((entry, index) => {
        const height = heights[index];
        if (current.length && used + height > capacity) {
          packed.push(current);
          current = [];
          used = 0;
          capacity = continuationCapacity;
        }
        current.push(entry);
        used += height;
      });
      if (current.length) packed.push(current);
      setPages(packed.length ? packed : [[]]);
    };

    const frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    if (measurementRef.current) observer.observe(measurementRef.current);
    window.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [entries, options.festival, options.event, options.category, options.session, options.venue]);

  return <>
    <div className="registration-paper registration-roster roster-measurement" ref={measurementRef} aria-hidden="true">
      <div ref={firstHeadingRef}><FirstPageHeading options={options} count={entries.length} /></div>
      <div ref={continuationHeadingRef}><ContinuationHeading options={options} /></div>
      <table className="roster-table"><colgroup>{[5, 19, 29, 22, 9, 7, 9].map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>
        <thead><tr ref={tableHeadRef}>{["SL", "Registration No.", "Participant / Team", "Institution", "Class", "Present", "Remarks"].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{entries.map((entry, index) => {
          const previous = entries[index - 1];
          const group = grouped && (!previous || entry.festival !== previous.festival || entry.event !== previous.event || entry.category !== previous.category);
          return <tr key={entry.id} ref={node => { rowRefs.current[index] = node; }} className={group ? "sheet-group-start" : undefined}>
            <td>{index + 1}</td><td className="registration-number">{entry.id}</td><td className="participant-cell">{entry.name}{entry.team && <small className="team-name">Team: {entry.team}</small>}{group && <small className="sheet-group-label">{[entry.festival, entry.event, entry.category].filter(Boolean).join(" · ")}</small>}</td><td>{entry.institution}</td><td>{entry.grade}</td><td><span className="attendance-box" /></td><td />
          </tr>;
        })}</tbody>
      </table>
    </div>
    {pages.map((pageEntries, pageIndex) => <article className="registration-paper registration-roster" key={`${pageIndex}-${pageEntries[0]?.id ?? "empty"}`}>
      {pageIndex === 0 ? <FirstPageHeading options={options} count={entries.length} /> : <ContinuationHeading options={options} />}
      <RowsTable entries={pageEntries} start={pageEntries.length ? entries.indexOf(pageEntries[0]) + 1 : 1} options={options} />
      <footer className="roster-footer"><span>DRMC Science Club · Festival Operations</span><span>{entries.length} listed · {options.reference} · Prepared {options.timestamp} (Dhaka)</span></footer>
    </article>)}
  </>;
}

export function BrandedSheet({ page, options: o, entries }: { page: number; options: SheetProps; entries?: FilledRow[] }) {
  if (entries !== undefined) return <RosterPages options={o} entries={entries} />;
  return <article className="registration-paper">
    <ClubHeading />
    <section className="sheet-title"><h1>{o.festival}</h1><h2>{o.event}</h2><p>On-spot Registration Sheet</p></section>
    <dl>{[["Category", o.category], ["Date / Session", o.session], ["Venue", o.venue], ["Total participants", o.total?.toString() ?? ""]].filter(([label, value]) => value || label === "Total participants").map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <table><colgroup>{(o.showCategory ? [5, 20, 24, 22, 7, 10, 5, 7] : [5, 20, 26, 27, 8, 6, 8]).map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>
      <thead><tr>{["SL", "Registration No.", "Participant / Team", "Institution", "Class", ...(o.showCategory ? ["Category"] : []), "Present", "Remarks"].map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{Array.from({ length: o.rows }, (_, i) => <tr key={i}><td>{o.start + (page - 1) * o.rows + i}</td><td /><td /><td /><td />{o.showCategory && <td />}<td><span className="attendance-box" /></td><td /></tr>)}</tbody>
    </table>
    <footer><span>DRMC Science Club | Festival Operations</span><span>{o.reference} · {o.timestamp} (Dhaka)</span><span>Page {page} of {o.pages}</span></footer>
  </article>;
}
