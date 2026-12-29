import {getAdminIdentity} from "@/lib/auth";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {z} from "zod";
import {canManageCampusAmbassadors} from "@/lib/campus-ambassador";

export const dynamic="force-dynamic";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}) {
  const identity=await getAdminIdentity();
  if(!identity||!canManageCampusAmbassadors(identity.role))
    return new Response("Administrator access required.",{status:403,headers:{"Cache-Control":"no-store"}});
  const {id}=await params;
  if(!z.uuid().safeParse(id).success) return new Response("Not found.",{status:404});
  const client=createSupabaseAdminClient();
  const {data,error}=await client.from("campus_ambassador_applications").select("photo_path").eq("id",id).maybeSingle();
  if(error||!data) return new Response("Not found.",{status:404});
  const downloaded=await client.storage.from("ca-private").download(data.photo_path);
  if(downloaded.error||!downloaded.data) return new Response("Photo unavailable.",{status:404});
  const type=downloaded.data.type;
  if(!["image/jpeg","image/png","image/webp","image/avif"].includes(type)) return new Response("Photo unavailable.",{status:415});
  return new Response(downloaded.data,{headers:{"Content-Type":type,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
