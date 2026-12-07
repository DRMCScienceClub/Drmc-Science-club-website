import { z } from "zod";
import { MENTOR_QUOTE_LIMIT, mentorPositions } from "@/lib/mentors";

export const mentorSchema = z.object({
  position: z.enum(mentorPositions),
  name: z.string().trim().max(120),
  role_title: z.string().trim().max(120),
  quote: z.string().trim().max(MENTOR_QUOTE_LIMIT),
  portrait_media_id: z.union([z.uuid(), z.literal("")]),
  portrait_x: z.coerce.number().int().min(0).max(100),
  portrait_y: z.coerce.number().int().min(0).max(100),
  display_order: z.coerce.number().int().min(1).max(3),
  status: z.enum(["draft", "published"]),
}).superRefine((value, context) => {
  if (value.status !== "published") return;
  for (const key of ["name", "role_title", "quote"] as const) {
    if (!value[key]) context.addIssue({ code: "custom", path: [key], message: "Required before publishing." });
  }
});
