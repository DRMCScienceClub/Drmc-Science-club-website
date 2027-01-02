export type Participant = {
  source?:string;
  isTest?:boolean;
  groupId?:string|null;
  number:string;grade:string|null;usesCategories:boolean;
  verification?:string;
  attendance?:string;
  id:string; festival:string; event:string; category:string; name:string; institution:string;
  team:string; status:string; person:string|null; created:string;
  selectedOlympiads?:string[];
  caReference?:string;
  bkashTransactionId?:string|null;
  festivalId:string; segment:string; session:string; venue:string;
};
export const initialFilters = {source:"",festivalId:"",segment:"",category:"",grade:"",status:"registered",recordType:"all",search:"",sort:"name"};
export function matching(rows:Participant[], filters:typeof initialFilters) {
  const query = filters.search.trim().toLocaleLowerCase();
  return rows.filter(r => (filters.recordType==="all" || (filters.recordType==="test" ? r.isTest : !r.isTest)) && (["source","festivalId","segment","category","grade","status"] as const).every(k => !filters[k] || r[k]===filters[k])
    && [r.name,r.number,r.id,r.institution,r.team,r.caReference??"",r.bkashTransactionId??"",...(r.selectedOlympiads??[])].some(s=>s.toLocaleLowerCase().includes(query)))
    .sort((a,b)=>(filters.sort==="newest" ? b.created.localeCompare(a.created) :
      filters.sort==="institution" ? a.institution.localeCompare(b.institution) : a.name.localeCompare(b.name)) || a.id.localeCompare(b.id));
}
export function counts(rows:Participant[]) {
  return {people:new Set(rows.flatMap(r=>r.person?[r.person]:[])).size, unlinked:rows.filter(r=>!r.person).length,
    teams:new Set(rows.filter(r=>r.team).map(r=>r.groupId??JSON.stringify([r.festivalId,r.institution.trim().toLowerCase(),r.team.trim().toLowerCase()]))).size};
}
export function printableRows(rows:Participant[],includeTests=false) {
  return rows.filter(row=>includeTests || !row.isTest);
}
export function printRows(rows:Participant[], ids:Set<string>|null) {
  return ids ? rows.filter(r=>ids.has(r.id)) : rows;
}
export function sheetPages(rows:Participant[]) {
  const pages:Participant[][]=[];
  let page:Participant[]=[];
  let used=0;
  let previousGroup="";
  const capacity=38;
  for(const row of rows) {
    const group=JSON.stringify([row.festivalId,row.segment,row.category]);
    // Reserve space for a group heading and for names that need several lines.
    const cost=Math.max(1,Math.ceil(row.name.length/26),Math.ceil(row.institution.length/25),Math.ceil(row.number.length/24))+(row.team?1:0);
    const heading=group!==previousGroup?1:0;
    if(page.length && used+cost+heading>capacity) {
      pages.push(page);
      page=[];
      used=0;
      previousGroup="";
    }
    if(group!==previousGroup) used+=1;
    page.push(row);
    used+=cost;
    previousGroup=group;
  }
  if(page.length) pages.push(page);
  return pages;
}
