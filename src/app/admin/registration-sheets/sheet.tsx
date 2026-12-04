import Image from "next/image";
import "./sheet.css";

type SheetProps = {
  festival: string; event: string; category: string; session: string; venue: string;
  pages: number; rows: number; start: number; reference: string; timestamp: string;
};
type FilledRow = {id:string; name:string; team:string; institution:string};
export function BrandedSheet({page, options:o, entries}: {page:number; options:SheetProps; entries?: FilledRow[]}) {
  return <article className="registration-paper">
    <header><Image unoptimized loading="eager" src="/images/brand/drmc-college-crest.png" alt="DRMC crest" width={110} height={103}/>
      <div><strong>Dhaka Residential Model College</strong><small>Mohammadpur, Dhaka-1207</small><b>DRMC SCIENCE CLUB</b></div>
      <Image unoptimized loading="eager" src="/images/brand/drmc-science-club-logo.png" alt="DRMC Science Club" width={120} height={90}/></header>
    <section className="sheet-title"><h1>{o.festival}</h1><h2>{o.event}</h2><p>{entries ? "Participant Registration List" : "On-spot Registration Sheet"}</p></section>
    <dl>{[["Category",o.category],["Date / Session",o.session],["Venue",o.venue],["Total participants",""]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <table><colgroup>{[7,13,29,27,9,15].map(w => <col key={w} style={{width:w+"%"}}/>)}</colgroup><thead><tr>{["SL","Reg. ID","Participant name","Institution","Present","Remarks"].map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{Array.from({length:entries?.length ?? o.rows},(_,i) => {
        const entry=entries?.[i];
        return <tr key={entry?.id??i}><td>{o.start+(entries?0:(page-1)*o.rows)+i}</td><td>{entry?.id}</td><td>{entry?.name}{entry?.team && <small className="block">Team: {entry.team}</small>}</td><td>{entry?.institution}</td><td><span className="attendance-box"/></td><td/></tr>;
      })}</tbody></table>
    <footer><span>DRMC Science Club | Festival Operations</span><span>{o.reference} · {o.timestamp} (Dhaka)</span><span>Page {page} of {o.pages}</span></footer>
  </article>;
}
