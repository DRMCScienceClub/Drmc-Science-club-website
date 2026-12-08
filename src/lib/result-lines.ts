export function parseResultLines(text: string): string[] {
  return text.split(/\r?\n/).map(line => line.trim().replace(/^(?:\d+[.)]|[-*•])\s+/u, "")).filter(Boolean);
}

export interface ResultPublication {
  position:string; awards:string[]; recipient:string; project:string; team:boolean;
  members:string[]; missing:boolean; linked:boolean; projectRequired:boolean;
  category:string; categories:string[]; across:boolean;
}

export function publicationError(row:ResultPublication) {
  if(!row.position && !row.awards.length)return "Add a position, medal or special award.";
  if(row.across && !row.awards.length)return "Across categories requires a special award.";
  if(row.category && row.categories.length && !row.categories.includes(row.category))return "Choose a configured category.";
  if(row.categories.length && !row.category && !row.across)return "Choose the participant category.";
  if(!row.team && !row.recipient)return "Enter the participant name.";
  if(row.projectRequired && !row.project)return "This segment requires a project title.";
  if(row.team && !row.project && !row.recipient)return "Enter a team name or project title.";
  if(row.team && !row.members.length && (row.linked || !row.missing))return "Enter all participant names.";
  if(row.missing && row.members.length)return "Remove the historical exception when member names are known.";
  return "";
}
