export type OlympiadChoice={name:string;description?:string;groups:string[];enabled:boolean};
export function validateOlympiadSelection(choices:readonly OlympiadChoice[],selected:readonly string[],group:string){
  if(!selected.length)return "Choose at least one Olympiad.";
  if(new Set(selected).size!==selected.length)return "Choose each Olympiad only once.";
  for(const name of selected){
    const choice=choices.find(item=>item.enabled&&item.name===name);
    if(!choice||!Array.isArray(choice.groups)||!choice.groups.includes(group))return "One or more selected Olympiads are unavailable for your academic group.";
  }
  return null;
}
export function olympiadSelectionSummary(selected:readonly string[]){
  return {selected:[...selected],totalLabel:"Total: Free" as const};
}
