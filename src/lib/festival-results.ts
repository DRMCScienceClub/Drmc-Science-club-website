import type {FestivalResult,FestivalSegment} from "@/types/content";

export function publishedSegmentResults(results:FestivalResult[],segment:FestivalSegment) {
  return results.filter(result=>(result.status??"published")==="published" &&
    (result.segmentSlug===segment.slug || (!result.segmentSlug && result.segment.trim().toLowerCase()===segment.title.trim().toLowerCase())));
}

export function groupResultsByCategory(results:FestivalResult[]) {
  const groups=new Map<string,FestivalResult[]>();
  for(const result of results){
    const key=result.across_categories?"Across categories":result.category?.trim()||"Overall results";
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(result);
  }
  return groups;
}
