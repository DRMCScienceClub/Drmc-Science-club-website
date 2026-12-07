export const mentorPositions = ["principal", "chief_moderator", "moderator"] as const;
export type MentorPosition = (typeof mentorPositions)[number];
export const mentorPositionLabels: Record<MentorPosition, string> = {
  principal: "Principal",
  chief_moderator: "Chief Club Moderator",
  moderator: "Club Moderator",
};
export const MENTOR_QUOTE_LIMIT = 10_000;

export type Mentor = {
  position: MentorPosition;
  name: string;
  role_title: string;
  quote: string;
  portrait_media_id: string | null;
  portrait_url: string | null;
  portrait_x: number;
  portrait_y: number;
  display_order: number;
  status: "draft" | "published";
};

export function mentorSort(a: Mentor, b: Mentor) {
  return a.display_order - b.display_order || mentorPositions.indexOf(a.position) - mentorPositions.indexOf(b.position);
}
