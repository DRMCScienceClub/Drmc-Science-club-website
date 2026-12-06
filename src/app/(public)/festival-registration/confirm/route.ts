import {NextResponse,type NextRequest} from "next/server";

export const dynamic="force-dynamic";
export async function GET(request:NextRequest) {
  return NextResponse.redirect(new URL("/festival-registration",request.url));
}
