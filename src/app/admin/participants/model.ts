export type Participant = {
  groupId?:string|null;
  number:string;grade:string|null;usesCategories:boolean;
  verification?:string;
  attendance?:string;
  id:string; festival:string; event:string; category:string; name:string; institution:string;
  team:string; status:string; person:string|null; created:string;
  festivalId:string; segment:string; session:string; venue:string;
};
export const initialFilters = {festivalId:"",segment:"",category:"",grade:"",status:"registered",search:"",sort:"name"};
export function matching(rows:Participant[], filters:typeof initialFilters) {
  const query = filters.search.trim().toLocaleLowerCase();
  return rows.filter(r => (["festivalId","segment","category","grade","status"] as const).every(k => !filters[k] || r[k]===filters[k])
    && [r.name,r.number,r.id,r.institution,r.team].some(s=>s.toLocaleLowerCase().includes(query)))
    .sort((a,b)=>(filters.sort==="newest" ? b.created.localeCompare(a.created) :
      filters.sort==="institution" ? a.institution.localeCompare(b.institution) : a.name.localeCompare(b.name)) || a.id.localeCompare(b.id));
}
export function counts(rows:Participant[]) {
  return {people:new Set(rows.flatMap(r=>r.person?[r.person]:[])).size, unlinked:rows.filter(r=>!r.person).length,
    teams:new Set(rows.filter(r=>r.team).map(r=>r.groupId??JSON.stringify([r.festivalId,r.institution.trim().toLowerCase(),r.team.trim().toLowerCase()]))).size};
}
export function printRows(rows:Participant[], ids:Set<string>|null) {
  return ids ? rows.filter(r=>ids.has(r.id)) : rows;
}
export function sheetPages(rows:Participant[]) {
  const groups = new Map<string,Participant[]>();
  for(const row of rows) {
    const key=JSON.stringify([row.festivalId,row.segment]);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(row);
  }
  const pages:Participant[][]=[];
  for(const group of groups.values()) {
    const units=new Map<string,Participant[]>();
    for(const row of group){
      const key=row.groupId??row.id;
      if(!units.has(key))units.set(key,[]);
      units.get(key)!.push(row);
    }
    let page:Participant[]=[];
    let used=0;
    for(const unit of units.values()) {
      const unitCost=unit.reduce((sum,row)=>sum+Math.max(1,Math.ceil(row.name.length/26),Math.ceil(row.institution.length/25))+(row.team?1:0),0);
      if(page.length && used+unitCost>40) {pages.push(page);page=[];used=0;}
      for(const row of unit){
        const cost=Math.max(1,Math.ceil(row.name.length/26),Math.ceil(row.institution.length/25))+(row.team?1:0);
        if(page.length && used+cost>40) {pages.push(page);page=[];used=0;}
        page.push(row);used+=cost;
      }
    }
    if(page.length) pages.push(page);
  }
  return pages;
}
