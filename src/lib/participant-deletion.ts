import {z} from "zod";
import type {Participant} from "@/app/admin/participants/model";

export const bulkParticipantDeletionSchema=z.object({
  ids:z.array(z.uuid()).min(1).max(500),
  expectedIds:z.array(z.uuid()).min(1).max(1000),
  confirmed:z.literal(true),
});

/** Test cleanup removes a whole test team; real cleanup removes selected rows. */
export function participantDeletionPlan(rows:Participant[],selectedIds:ReadonlySet<string>){
  const selected=rows.filter(row=>selectedIds.has(row.id));
  const testRoots=new Set(selected.filter(row=>row.isTest).map(row=>row.groupId??row.id));
  const affected=rows.filter(row=>selectedIds.has(row.id)||(row.isTest&&testRoots.has(row.groupId??row.id)));
  return {selected,affected,realCount:affected.filter(row=>!row.isTest).length,
    testCount:affected.filter(row=>row.isTest).length,extraTeamMembers:affected.length-selected.length};
}
