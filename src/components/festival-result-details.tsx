import type {FestivalResult} from "@/types/content";
export function FestivalResultDetails({result}:{result:FestivalResult}) {
  return <div className="space-y-2 break-words">
    {result.project && <p className="font-semibold">{result.project}</p>}
    {result.awards?.map((award,i)=><p key={i} className="font-semibold text-teal-700">{award}</p>)}
    {!!result.members?.length && <ol className="list-decimal pl-6">{result.members.map((name,i)=><li key={i}>{name}</li>)}</ol>}
    {result.historical_missing && <p>Member names not available in the published source.</p>}
    {result.public_note && <p>{result.public_note}</p>}
    {result.source_reference && <p>Source · {result.source_reference}</p>}
  </div>;
}
