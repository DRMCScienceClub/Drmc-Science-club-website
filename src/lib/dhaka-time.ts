const localDateTime=/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const localDate=/^\d{4}-\d{2}-\d{2}$/;
const explicitZone=/(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/i;

/** Admin clock values without an offset are times in Asia/Dhaka. */
export function parseDhakaDateTime(value:string):number|undefined {
  const text=value.trim();
  if(!text)return undefined;
  const datePart=text.slice(0,10);
  const calendarDate=new Date(`${datePart}T00:00:00Z`);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(datePart) ||
    !Number.isFinite(calendarDate.getTime()) || calendarDate.toISOString().slice(0,10)!==datePart) return undefined;
  const local=localDateTime.test(text)||localDate.test(text);
  const timestamp=Date.parse(local?`${localDate.test(text)?`${text}T00:00`:text}+06:00`:text);
  if(!Number.isFinite(timestamp) || (!local&&!explicitZone.test(text)))return undefined;
  return timestamp;
}

export function dhakaIsoOrNull(value:unknown):string|null {
  if(typeof value!=="string" || !value.trim())return null;
  const timestamp=parseDhakaDateTime(value);
  return timestamp===undefined?null:new Date(timestamp).toISOString();
}

export function dhakaLocalInput(value:string):string {
  const timestamp=parseDhakaDateTime(value);
  if(timestamp===undefined)return "";
  const parts=new Intl.DateTimeFormat("en-GB",{
    timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23",
  }).formatToParts(new Date(timestamp));
  const part=(name:string)=>parts.find(item=>item.type===name)?.value??"";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}
