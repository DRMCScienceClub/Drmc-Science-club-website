/** Pack measured rows into separately sized first/continuation A4 pages. */
export function paginateMeasuredRows<T>(rows:readonly T[],heights:readonly number[],firstCapacity:number,continuationCapacity:number):T[][] {
  if(rows.length!==heights.length||heights.some(height=>!Number.isFinite(height)||height<=0)
    ||!Number.isFinite(firstCapacity)||!Number.isFinite(continuationCapacity)||firstCapacity<=0||continuationCapacity<=0)
    throw new Error("Invalid measured roster dimensions.");
  const pages:T[][]=[[]];
  let used=0;
  rows.forEach((row,index)=>{
    let page=pages[pages.length-1];
    const capacity=pages.length===1?firstCapacity:continuationCapacity;
    if(page.length&&used+heights[index]>capacity){page=[];pages.push(page);used=0;}
    page.push(row);used+=heights[index];
  });
  return pages;
}

/** Short-list writing rows must also fit beneath wrapped participant entries. */
export function blankRowsForSpace(totalEntries:number,firstPageHeights:readonly number[],capacity:number,blankRowHeight:number,targetRows=12){
  const requested=Math.max(0,targetRows-totalEntries);
  const remaining=Math.max(0,capacity-firstPageHeights.reduce((sum,height)=>sum+height,0));
  return Math.min(requested,Math.floor(remaining/blankRowHeight));
}
