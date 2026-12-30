"use server";
import {parseResultLines as parseLines, publicationError} from "@/lib/result-lines";
import {requireRole} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {revalidateTag} from "next/cache";

export async function saveResult(form:FormData) {
  const identity = await requireRole(["editor","super_admin"],"/admin/results");
  const db=await createSupabaseServerClient();
  const field=(key:string)=>String(form.get(key)??"").trim();
  const id=field("id"), festival=field("festival"), segment=field("segment");
  const target=()=>db.from("festival_results");
  const filter={id,festival_id:festival,segment_slug:field("originalSegment"),updated_at:field("version")};
  if(field("version") && field("originalSegment")!==segment){
    const {data:parent}=await db.from("festivals").select("data").eq("id",festival).single();
    if(!parent || parent.data?.segments?.some((s:{slug:string})=>s.slug===field("originalSegment")))return "Open the result in its original segment.";
  }
  if(field("operation")==="delete"){
    if (identity.role !== "super_admin") return "Only a super administrator can delete results.";
    const {data,error}=await target().delete().match(filter).select("id").maybeSingle();
    if(error||!data)return "Deletion failed. Refresh to check the latest version.";
  } else {
    const {data:parent}=await db.from("festivals").select("data").eq("id",festival).single();
    const rules=parent?.data?.segments?.find((s:{slug:string})=>s.slug===segment);
    if(!rules)return "Select a segment in this festival.";
    const members=parseLines(field("members")), awards=parseLines(field("awards"));
    const team=field("type")==="team", published=field("operation")==="publish";
    const registration=field("registration")||null;
    const missing=team&&!registration&&form.has("missing");
    const across=form.has("across");
    const categories=[...(rules.categoryRules??[]).map((c:{name:string})=>c.name),...String(rules.resultCategories??"").split(",").map(s=>s.trim()).filter(Boolean)];
    if(published){
      const problem=publicationError({position:field("position"),awards,recipient:field("recipient"),project:field("project"),team,members,missing,linked:!!registration,projectRequired:rules.requiresProject===true,category:field("category"),categories,across});
      if(problem)return problem;
    }
    if(registration&&team&&!members.length)return "Keep the registered team members.";
    let ids:string[]=[];
    if(registration){
      if(!/^[0-9a-f-]{36}$/i.test(registration))return "Invalid registration.";
      const {data:rows}=await db.from("festival_registrations").select("id,team_name,status,email_verification_state,is_test").eq("festival_id",festival).eq("segment_slug",segment).or(`id.eq.${registration},group_id.eq.${registration}`);
      if(!rows?.some(r=>r.id===registration)||rows.some(r=>r.is_test||r.status!=="registered"||!["verified","desk"].includes(r.email_verification_state))||Boolean(rows[0].team_name)!==team||(team&&members.length<rows.length))return "Check the confirmed registration and include every member.";
      ids=rows.map(r=>r.id);
    }
    const row={festival_id:festival,segment_slug:segment,registration_id:registration,member_ids:ids,recipient:field("recipient"),project:field("project"),members:team?members:[],awards,position:field("position"),result_type:team?"team":"individual",category:field("category"),grade:field("grade"),institution:field("institution"),status:published?"published":"draft",public_note:field("note"),private_note:field("private"),source_reference:field("source"),historical_missing:missing,across_categories:across,is_tie:form.has("tie"),sort_order:Number(field("order"))||0};
    const query=field("version")?target().update(row).match(filter):target().insert({...row,id});
    const {data,error}=await query.select("id").maybeSingle();
    if(error?.code==="23505")return "This result already exists. Open the existing result to edit its awards.";
    if(error||!data)return "Save failed. Check the registration or refresh to review a newer edit.";
  }
  revalidateTag("content:festivals",{expire:0});
  return "Saved.";
}


export async function findRegistration(f:string,s:string,q:string,page=0){
  await requireRole(["editor","super_admin"],"/admin/results");
  const db=await createSupabaseServerClient();
  const {data,error}=await db.rpc("find_result_registrations_page",{f,s,q:q.trim().slice(0,180),page_offset:Math.max(0,page)*30,page_size:31});
  if(error)throw new Error("Registration search failed.");
  return data as {id:string;number:string;team:string;roster:{name:string;institution:string;grade:string;category:string}[]}[];
}
