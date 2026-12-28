"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import "./sheet.css";
import {paginateMeasuredRows,blankRowsForSpace} from "@/lib/roster-pagination";

type SheetProps = {
  festival: string; event: string; category: string; session: string; venue: string;
  pages: number; rows: number; start: number; reference?: string; timestamp?: string;
  showCategory?: boolean; total?: number;
};
type FilledRow = { isTest?:boolean; id: string; name: string; team: string; institution: string; grade: string; category: string; festival?: string; event?: string; selectedOlympiads?:string[] };

function ClubHeading({ roster = false }: { roster?: boolean }) {
  return <header className="sheet-brand-heading">
    <Image unoptimized loading="eager" src="/images/brand/drmc-college-crest.png" alt="DRMC crest" width={110} height={103} />
    <div><strong>Dhaka Residential Model College</strong>{roster ? <><b>DRMC SCIENCE CLUB / FESTIVAL OPERATIONS</b><small>Mohammadpur, Dhaka-1207</small></> : <><small>Mohammadpur, Dhaka-1207</small><b>DRMC SCIENCE CLUB</b></>}</div>
    <Image unoptimized loading="eager" src="/images/brand/drmc-science-club-logo.png" alt="DRMC Science Club" width={120} height={90} />
  </header>;
}

function FirstPageHeading({ options: o, count }: { options: SheetProps; count: number }) {
  return <div className="roster-first-heading">
    <ClubHeading roster />
    <section className="roster-title"><h1>Participant Check-in List</h1><p>Festival / segment roster</p></section>
    <dl>{[["Festival", o.festival], ["Segment", o.event], ["Category", o.category], ["Date / Session", o.session], ["Venue", o.venue], ["Registered", String(count)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "To be assigned"}</dd></div>)}</dl>
  </div>;
}

function ContinuationHeading({ options: o }: { options: SheetProps }) {
  return <div className="roster-continuation-heading">
    <strong>{o.festival}</strong>
    <span>{o.event}</span>
    {o.category && <span>{o.category}</span>}
  </div>;
}

function RowsTable({ entries, start, options: o, blanks = 0, measure = false }: { entries: FilledRow[]; start: number; options: SheetProps; blanks?: number; measure?: boolean }) {
  const grouped = o.festival === "Selected festivals" || o.event === "Selected segments" || o.category === "See entries";
  return <table className="roster-table"><colgroup>{[6, 18, 27, 20, 10, 9, 10].map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>
    <thead><tr>{["No.", "Registration ID", "Participant / Team", "Institution", "Class", "Present", "Remarks"].map(label => <th key={label}>{label}</th>)}</tr></thead>
    <tbody>{entries.map((entry, index) => {
      const previous = entries[index - 1];
      const group = grouped && (measure || !previous || entry.festival !== previous.festival || entry.event !== previous.event || entry.category !== previous.category);
      return <tr key={entry.id} className={group ? "sheet-group-start" : undefined}>
        <td>{start + index}</td><td className="registration-number">{entry.id}</td>
        <td className="participant-cell">{entry.isTest&&<strong>TEST · </strong>}{entry.name}{entry.team && <small className="team-name">Team: {entry.team}</small>}{entry.selectedOlympiads?.length ? <small className="team-name">Olympiads: {entry.selectedOlympiads.join(", ")}</small> : null}{group && <small className="sheet-group-label">{[entry.festival, entry.event, entry.category].filter(Boolean).join(" · ")}</small>}</td>
        <td>{entry.institution}</td><td>{entry.grade}</td><td><span className="attendance-box" /></td><td />
      </tr>;
    })}{Array.from({ length: blanks }, (_, index) => <tr key={`blank-${index}`}>
      <td>{start + entries.length + index}</td><td /><td /><td /><td /><td><span className="attendance-box" /></td><td />
    </tr>)}</tbody>
  </table>;
}

const MINIMUM_FIRST_PAGE_ROWS = 12;

function CheckInSummary({ count }: { count: number }) {
  return <section className="roster-summary">
    <h2>Check-in summary</h2>
    <div className="roster-summary-grid">{["On roster", "Present", "Absent", "Walk-ins"].map((label, index) =>
      <div key={label}><strong>{label}</strong><span>{index === 0 ? count : "________"}</span></div>
    )}</div>
    <h2>Desk notes / exceptions</h2>
    <div className="roster-notes" />
  </section>;
}

function RosterPages({ options, entries }: { options: SheetProps; entries: FilledRow[] }) {
  const [pages, setPages] = useState(() => [entries]);
  const [firstPageBlanks,setFirstPageBlanks]=useState(()=>Math.max(0,MINIMUM_FIRST_PAGE_ROWS-entries.length));
  const measurementRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = measurementRef.current;
    if (!root) return;
    const measure = () => {
      const height = (selector: string) => root.querySelector(selector)?.getBoundingClientRect().height ?? 0;
      const budget = height(".roster-page-budget") - height(".roster-table thead") - height(".roster-footer") - 4;
      const firstBudget = budget - height(".roster-first-heading") - height(".roster-summary");
      const nextBudget = budget - height(".roster-continuation-heading");
      const measuredRows = Array.from(root.querySelectorAll("tbody tr"), row => row.getBoundingClientRect().height);
      const heights=measuredRows.slice(0,entries.length);
      const blankHeight=measuredRows[entries.length];
      if(firstBudget<=0||nextBudget<=0||!blankHeight||heights.some(value=>value<=0))return;
      const packed=paginateMeasuredRows(entries,heights,firstBudget,nextBudget);
      setPages(packed);
      setFirstPageBlanks(blankRowsForSpace(entries.length,heights.slice(0,packed[0].length),firstBudget,blankHeight,MINIMUM_FIRST_PAGE_ROWS));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [entries, options]);

  return <>
    <div className="registration-paper registration-roster roster-measurement" ref={measurementRef} aria-hidden="true">
      <div className="roster-page-budget" />
      <FirstPageHeading options={options} count={entries.length} />
      <ContinuationHeading options={options} />
      <RowsTable entries={entries} start={1} options={options} measure blanks={1} />
      <CheckInSummary count={entries.length} />
      <footer className="roster-footer">Page 1 of 1</footer>
    </div>
    {pages.map((pageEntries, index) => <article className="registration-paper registration-roster" key={index}>
      {index === 0 ? <FirstPageHeading options={options} count={entries.length} /> : <ContinuationHeading options={options} />}
      <RowsTable entries={pageEntries} start={pageEntries.length ? entries.indexOf(pageEntries[0]) + 1 : 1} options={options}
        blanks={index === 0 ? firstPageBlanks : 0} />
      {index === 0 && <CheckInSummary count={entries.length} />}
      <footer className="roster-footer">
        {index === 0 && <div className="roster-signatures"><span>Prepared by: __________________</span><span>Checked by: __________________</span></div>}
        <strong>Page {index + 1} of {pages.length}</strong>
      </footer>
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
