import type { IconName } from "@/components/ui/icon";

export const publicationStatuses = ["draft", "published", "archived"] as const;
export type PublicationStatus = (typeof publicationStatuses)[number];

export type CmsTable =
  | "festivals"
  | "activities"
  | "achievements"
  | "magazines"
  | "executive_panels"
  | "notifications";

export type CmsResourceKey =
  | "festivals"
  | "activities"
  | "achievements"
  | "magazines"
  | "executives"
  | "notifications";

export type CmsField = {
  name: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "datetime-local" | "url" | "select" | "checkbox" | "json";
  required?: boolean;
  help?: string;
  options?: ReadonlyArray<{ label: string; value: string }>;
  placeholder?: string;
  fullWidth?: boolean;
};

export type CmsResource = {
  key: CmsResourceKey;
  table: CmsTable;
  label: string;
  singular: string;
  description: string;
  icon: IconName;
  publicBasePath?: string;
  fields: readonly CmsField[];
};

const commonFields: readonly CmsField[] = [
  { name: "title", label: "Title", type: "text", required: true, fullWidth: true },
  {
    name: "slug",
    label: "URL slug",
    type: "text",
    help: "Leave blank to generate it from the title.",
  },
  {
    name: "cover_image_url",
    label: "Cover image URL",
    type: "url",
    help: "Upload an image here, choose an existing one, or use an approved asset URL.",
  },
  {
    name: "summary",
    label: "Summary",
    type: "textarea",
    required: true,
    fullWidth: true,
    help: "A concise public introduction. Plain text only.",
  },
];

const advancedDataField: CmsField = {
  name: "data_json",
  label: "Additional page details",
  type: "json",
  fullWidth: true,
  help: "Edit descriptions, galleries, highlights, people, and other presentation details using visual controls.",
};

export const cmsResources: readonly CmsResource[] = [
  {
    key: "festivals",
    table: "festivals",
    label: "Festivals",
    singular: "festival",
    description: "Edit editions, segments, schedules, results, sponsors, and partners.",
    icon: "atom",
    publicBasePath: "/festivals",
    fields: [
      ...commonFields,
      { name: "edition", label: "Edition", type: "text", required: true },
      { name: "festival_year", label: "Year", type: "number", required: true },
      { name: "festival_phase", label: "Festival phase", type: "select", required: true, options: [
        {label:"Upcoming",value:"upcoming"},{label:"Ongoing",value:"ongoing"},{label:"Completed",value:"completed"},
      ], help:"Choose Completed only when the festival is finished. An upcoming festival may still have open registration." },
      { name: "starts_at", label: "Starts", type: "datetime-local", help:"Date and time in Asia/Dhaka." },
      { name: "ends_at", label: "Ends", type: "datetime-local", help:"Date and time in Asia/Dhaka." },
      { name: "venue", label: "Venue", type: "text" },
      {
        name: "registration_status",
        label: "Registration",
        type: "select",
        required: true,
        options: [
          { label: "Opening soon", value: "opening-soon" },
          { label: "Open", value: "open" },
          { label: "Closed", value: "closed" },
          { label: "Not required", value: "not-required" },
        ],
      },
      { name: "registration_opens_at", label: "Registration opens", type: "datetime-local", help:"Optional. Date and time in Asia/Dhaka." },
      { name: "registration_closes_at", label: "Registration closes", type: "datetime-local", help:"Optional. Date and time in Asia/Dhaka." },
      { name: "brochure_url", label: "Festival brochure", type: "url", help: "Upload a PDF here or use an approved URL." },
      { name: "rulebook_url", label: "Festival rulebook", type: "url", help: "Upload a PDF here or use an approved URL." },
      {
        name: "sponsors_json",
        label: "Sponsors",
        type: "json",
        fullWidth: true,
        help: "JSON list of sponsor objects: name, role, href, and optional logo { src, alt, width, height }.",
      },
      {
        name: "partners_json",
        label: "Partners",
        type: "json",
        fullWidth: true,
        help: "JSON list of partner objects. Exact public role labels are preserved.",
      },
      {
        name: "segments_json",
        label: "Segments",
        type: "json",
        fullWidth: true,
        help: "JSON list of festival segments.",
      },
      {
        name: "schedule_json",
        label: "Schedule",
        type: "json",
        fullWidth: true,
        help: "JSON list of schedule days and their items.",
      },
      {
        name: "results_json",
        label: "Results",
        type: "json",
        fullWidth: true,
        help: "JSON list of result entries.",
      },
      advancedDataField,
    ],
  },
  {
    key: "activities",
    table: "activities",
    label: "Activities",
    singular: "activity",
    description: "Publish workshops, observations, competitions, outreach, and seminars.",
    icon: "flask",
    publicBasePath: "/activities",
    fields: [
      ...commonFields,
      {
        name: "category",
        label: "Category",
        type: "select",
        required: true,
        options: ["Workshop", "Observation", "Competition", "Outreach", "Seminar"].map((value) => ({ label: value, value })),
      },
      {
        name: "event_status",
        label: "Event state",
        type: "select",
        required: true,
        options: [
          { label: "Upcoming", value: "upcoming" },
          { label: "Completed", value: "completed" },
        ],
      },
      { name: "starts_at", label: "Starts", type: "datetime-local" },
      { name: "ends_at", label: "Ends", type: "datetime-local" },
      { name: "location", label: "Location", type: "text" },
      { name: "registration_label", label: "Registration button label", type: "text", placeholder: "Register now" },
      { name: "registration_url", label: "Registration URL", type: "url", help: "Leave blank when registration is unavailable." },
      advancedDataField,
    ],
  },
  {
    key: "achievements",
    table: "achievements",
    label: "Achievements",
    singular: "achievement",
    description: "Record awards, recipients, competitions, and approved photographs.",
    icon: "trophy",
    publicBasePath: "/achievements",
    fields: [
      ...commonFields,
      {
        name: "recipients",
        label: "Recipients",
        type: "text",
        help: "Separate multiple names with commas.",
      },
      { name: "competition", label: "Competition", type: "text", required: true },
      { name: "achievement_year", label: "Year", type: "number", help: "Required for new published achievements. Leave blank only for historical records with an unknown year." },
      { name: "achievement_month", label: "Month (1–12)", type: "number", help: "Optional. Enter a month only when it is known." },
      { name: "achievement_day", label: "Day (1–31)", type: "number", help: "Optional. Enter a day only when the month is known." },
      { name: "display_order", label: "Display order", type: "number", help: "Optional. For identical dates, a lower number appears first. Date order always takes priority." },
      { name: "certificate_url", label: "Certificate or evidence document", type: "url", help: "Upload an image or PDF here, or use an approved URL." },
      { name: "external_news_url", label: "External news URL", type: "url" },
      { name: "external_video_url", label: "External video URL", type: "url" },
      advancedDataField,
    ],
  },
  {
    key: "magazines",
    table: "magazines",
    label: "Magazines",
    singular: "magazine issue",
    description: "Manage Aurora covers, reader links, and approved PDF editions.",
    icon: "book",
    publicBasePath: "/magazines",
    fields: [
      ...commonFields,
      { name: "publication_year", label: "Publication year", type: "number", required: true },
      { name: "volume", label: "Volume", type: "text" },
      { name: "reader_url", label: "Online reader URL", type: "url" },
      { name: "pdf_url", label: "PDF URL", type: "url" },
      advancedDataField,
    ],
  },
  {
    key: "executives",
    table: "executive_panels",
    label: "Executive panels",
    singular: "executive panel",
    description: "Maintain sessions, exact designations, departments, and approved portraits.",
    icon: "users",
    publicBasePath: "/executives",
    fields: [
      ...commonFields,
      { name: "session_label", label: "Session", type: "text", required: true },
      { name: "starts_year", label: "Starts year", type: "number", required: true },
      { name: "ends_year", label: "Ends year", type: "number", required: true },
      {
        name: "is_current",
        label: "Current panel",
        type: "checkbox",
        help: "Only a published panel can be current. Drafts are saved as non-current until they are published.",
      },
      advancedDataField,
    ],
  },
  {
    key: "notifications",
    table: "notifications",
    label: "Notifications",
    singular: "notification",
    description: "Control scheduled public notices and urgent announcement bars.",
    icon: "globe",
    fields: [
      { name: "title", label: "Title", type: "text", required: true, fullWidth: true },
      { name: "slug", label: "Slug", type: "text" },
      { name: "message", label: "Message", type: "textarea", required: true, fullWidth: true },
      {
        name: "tone",
        label: "Tone",
        type: "select",
        required: true,
        options: [
          { label: "Information", value: "info" },
          { label: "Announcement", value: "announcement" },
          { label: "Urgent", value: "urgent" },
        ],
      },
      { name: "starts_at", label: "Starts", type: "datetime-local", required: true },
      { name: "ends_at", label: "Ends", type: "datetime-local" },
      { name: "link_label", label: "Link label", type: "text" },
      { name: "link_url", label: "Link URL", type: "url" },
    ],
  },
] as const;

export function getCmsResource(value: string) {
  return cmsResources.find((resource) => resource.key === value) ?? null;
}

export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}
