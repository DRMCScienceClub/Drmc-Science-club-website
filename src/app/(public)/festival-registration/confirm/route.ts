import {NextResponse,type NextRequest} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";

export const dynamic="force-dynamic";
export async function GET(request:NextRequest) {
  const destination=new URL("/festival-registration",request.url);
  const token=request.nextUrl.searchParams.get("token_hash");
  const code=request.nextUrl.searchParams.get("code");
  const type=request.nextUrl.searchParams.get("type");
  const client=await createSupabaseServerClient();
  const result=token && (type==="email"||type==="magiclink")
    ?await client.auth.verifyOtp({token_hash:token,type})
    :code?await client.auth.exchangeCodeForSession(code):{error:new Error("Invalid link")};
  if(result.error) destination.searchParams.set("error","expired");
  return NextResponse.redirect(destination);
}
