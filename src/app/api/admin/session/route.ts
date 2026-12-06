import {getAdminIdentity} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {isSupabaseConfigured} from "@/lib/supabase/config";

export const dynamic="force-dynamic";

export async function GET(){
  const headers={"Cache-Control":"private, no-store, max-age=0, must-revalidate"};
  if(!isSupabaseConfigured())return Response.json({ok:false},{status:401,headers});
  const identity=await getAdminIdentity();
  if(identity)return Response.json({ok:true},{headers});
  const supabase=await createSupabaseServerClient();
  const {data,error}=await supabase.auth.getUser();
  return Response.json({ok:false},{status:!error&&data.user?403:401,headers});
}
