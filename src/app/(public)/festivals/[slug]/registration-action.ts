"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const registration = z.object({
  festival: z.string().min(1).max(200),
  segment: z.string().min(1).max(200),
  participant: z.string().trim().min(2).max(120),
  institution: z.string().trim().min(2).max(180),
  email: z.email().max(254),
  request: z.uuid(),
  team: z.string().trim().max(100).default(""),
});

export async function registerParticipant(form: FormData) {
  const parsed = registration.safeParse(Object.fromEntries(form));
  if (!parsed.success) return {message:"Check your name, institution, email and event selection."};
  const entry = parsed.data;
  try {
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) throw new Error("Missing configuration");
    const hash = (value: string) => createHmac("sha256",secret).update(value).digest("hex");
    const requestHeaders = await headers();
    const address = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || requestHeaders.get("x-real-ip") || "unknown";
    const identity = [entry.festival,entry.segment,entry.email.toLowerCase(),entry.participant.normalize("NFKC").replace(/\s+/g," ").toLowerCase()];
    const {data,error} = await createSupabaseAdminClient().rpc("register_festival_participant_v2", {
      p_participant_key:hash(JSON.stringify(["participant", ...identity.slice(2)])),
      p_team:entry.team,
      p_festival:entry.festival, p_segment:entry.segment, p_name:entry.participant,
      p_institution:entry.institution, p_request_id:entry.request,
      p_identity_key:hash(JSON.stringify(identity)), p_rate_key:hash("festival-registration:"+address),
    });
    if (error?.message.includes("submission_rate_limit_exceeded")) return {message:"Too many registrations from this connection. Try again in an hour."};
    if (error?.message.includes("registration_unavailable")) return {message:"Registration is closed for this event."};
    if (error) throw new Error("Registration unavailable");
    if (!data) return {message:"A matching registration already exists. Contact the organizers if you need your reference."};
    if (!z.uuid().safeParse(data).success) throw new Error("Invalid reference");
    return {reference:String(data)};
  } catch {
    return {message:"Registration could not be confirmed. Please try again."};
  }
}
