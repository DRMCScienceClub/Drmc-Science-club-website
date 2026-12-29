/** Shared content primitives used by the public site and the mock admin. */
export interface ContentLink {
  label: string;
  href: string;
  external?: boolean;
  download?: boolean;
}

export interface ContentImage {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface NavigationItem {
  label: string;
  href: string;
  description?: string;
  highlighted?: boolean;
}

export interface Notice {
  id: string;
  updatedAt?: string;
  title: string;
  message: string;
  startsAt: string;
  endsAt: string;
  link?: ContentLink;
  tone: "info" | "announcement" | "urgent";
}

export interface SiteStat {
  label: string;
  value: string;
  description: string;
}

export interface SocialLink {
  platform: "Facebook" | "Instagram";
  label: string;
  handle: string;
  href: string;
}

export interface ContactDetails {
  institution: string;
  clubName: string;
  addressLines: string[];
  email: string;
  phone: string;
  officeHours: string;
  mapUrl: string;
}

export type FestivalStatus = "upcoming" | "ongoing" | "completed";
export type RegistrationStatus =
  | "opening-soon"
  | "open"
  | "closed"
  | "not-required";

export interface FestivalRegistration {
  status: RegistrationStatus;
  label: string;
  opensAt?: string;
  closesAt?: string;
  href?: string;
  note: string;
}

export interface FestivalSegment {
  id?: string;
  freeOlympiad?: boolean;
  olympiadPublished?: boolean;
  olympiadHeading?: string;
  olympiadSection?: boolean;
  olympiadEvents?: {name:string;description:string;groups:string[];enabled:boolean}[];
  registrationMode?: "individual" | "team" | "closed" | "";
  registrationKind?: "standard" | "project-display";
  minMembers?: number;
  maxMembers?: number;
  sameInstitution?: boolean;
  eligibleClasses?: string[];
  categoryRules?: {name:"Primary"|"Junior"|"Secondary"|"Senior"|"Open to All";classes:string[]}[];
  allowMixedClasses?: boolean;
  slug: string;
  title: string;
  category: string;
  summary?: string;
  instructions?: string;
  eligibility?: string;
  teamSize?: string;
  fee?: string;
}

export interface FestivalScheduleItem {
  time: string;
  title: string;
  description?: string;
  venue: string;
  segmentSlug?: string;
  segmentId?: string;
  startAt?: string;
  endAt?: string;
  endTime?: string;
  endDate?: string;
  kind?: "session" | "continuous";
}

export interface FestivalScheduleDay {
  date: string;
  label: string;
  items: FestivalScheduleItem[];
}

export interface FestivalResult {
  project?:string; members?:string[]; awards?:string[]; across_categories?:boolean; historical_missing?:boolean; public_note?:string; source_reference?:string;
  segment: string;
  segmentSlug?:string;
  position: string;
  recipient: string;
  institution: string;
  category?:string;
  grade?:string;
  resultType?:"individual"|"team";
  isTie?:boolean;
  status?:"draft"|"published";
}

export interface FestivalOrganization {
  name: string;
  role: string;
  href?: string;
  logo?: ContentImage;
}

export interface Festival {
  campusAmbassador?: {
    published:boolean; open:boolean; heading:string;
    rewards:{name:string;description:string;availability:string;eligibility:string;active:boolean}[];
  };
  publicationStatus?: "published" | "archived";
  resultsManaged?:boolean;
  slug: string;
  title: string;
  shortTitle: string;
  year: number;
  edition: string;
  theme: string;
  summary: string;
  description: string[];
  startDate: string;
  endDate: string;
  dateLabel: string;
  venue: string;
  venueAddress: string;
  status: FestivalStatus;
  recordStatus: "prototype" | "poster-verified";
  featured: boolean;
  coverImage: ContentImage;
  registration: FestivalRegistration;
  segmentSource?: "supplied-artwork" | "published-programme";
  segments: FestivalSegment[];
  schedule: FestivalScheduleDay[];
  results: FestivalResult[];
  resultsNote: string;
  sponsors: FestivalOrganization[];
  partners: FestivalOrganization[];
  gallery: ContentImage[];
  brochure?: ContentLink;
  rulebook?: ContentLink;
}

export type ActivityCategory =
  | "Workshop"
  | "Observation"
  | "Competition"
  | "Outreach"
  | "Seminar";
export type ActivityStatus = "upcoming" | "completed";

export interface Activity {
  slug: string;
  title: string;
  category: ActivityCategory;
  status: ActivityStatus;
  recordStatus: "prototype" | "poster-verified";
  featured: boolean;
  date: string;
  endDate?: string;
  dateLabel: string;
  location: string;
  excerpt: string;
  body: string[];
  image: ContentImage;
  gallery: ContentImage[];
  tags: string[];
  organizers: string[];
  highlights: string[];
  registration?: ContentLink;
  relatedFestivalSlug?: string;
  externalLinks?: ContentLink[];
  organizerContacts?: Array<{
    name: string;
    role?: string;
    email?: string;
    phone?: string;
  }>;
}

export interface Achievement {
  id: string;
  recipients: string[];
  award: string;
  competition: string;
  year?: number;
  month?: number;
  day?: number;
  displayOrder?: number;
  organizer?: string;
  location?: string;
  details: string[];
  image: ContentImage;
  gallery?: ContentImage[];
  certificate?: ContentLink;
  externalNews?: ContentLink;
  externalVideo?: ContentLink;
  /**
   * The numeric publication identifier from the supplied source artwork.
   * It provides a stable newest-first order when an exact event date is absent.
   */
  sourceOrder?: number;
}

export interface MagazineIssue {
  year: number;
  slug: string;
  title: string;
  subtitle: string;
  volume: string;
  publishedAt: string;
  pages: number;
  description: string;
  highlights: string[];
  coverImage: ContentImage;
  featured: boolean;
}

export interface ExecutiveMember {
  id: string;
  name: string;
  role: string;
  department: string;
  academicClass?: string;
  image: ContentImage;
}

export interface ExecutiveDepartment {
  name: string;
  description: string;
  members: ExecutiveMember[];
}

export interface ExecutivePanel {
  session: string;
  startYear: number;
  endYear: number;
  displayOrder?: number;
  isCurrent: boolean;
  recordStatus: "official-document" | "prototype";
  title: string;
  summary: string;
  groupImage?: ContentImage;
  moderator: ExecutiveMember;
  advisers: ExecutiveMember[];
  institutionalLeadership?: ExecutiveMember[];
  departments: ExecutiveDepartment[];
}

export interface SiteConfig {
  name: string;
  shortName: string;
  description: string;
  url: string;
  locale: string;
  established: number;
  institution: string;
}
