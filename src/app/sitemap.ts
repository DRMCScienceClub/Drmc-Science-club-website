import type { MetadataRoute } from "next";
import { siteConfig } from "@/data";
import { getAchievements, getActivities, getFestivals, getMagazines } from "@/lib/content";
import { getPublishedHomepageMentors } from "@/lib/content/mentors";
import { isIndexableFestivalSlug } from "@/lib/search-index";
import { publishedSegmentResults } from "@/lib/festival-results";

// CMS pages change independently of deployments and Supabase may be unavailable
// during a build. Generate the sitemap from published content at request time.
export const dynamic = "force-dynamic";

function validDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [activities, achievements, festivals, magazines, mentors] = await Promise.all([
    getActivities(),
    getAchievements(),
    getFestivals(),
    getMagazines(),
    getPublishedHomepageMentors(),
  ]);
  const staticPages: MetadataRoute.Sitemap = [
    { url: siteConfig.url, changeFrequency: "weekly", priority: 1 },
    { url: `${siteConfig.url}/about`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteConfig.url}/activities`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteConfig.url}/achievements`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${siteConfig.url}/festivals`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteConfig.url}/magazines`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteConfig.url}/executives`, changeFrequency: "yearly", priority: 0.7 },
    { url: `${siteConfig.url}/contact`, changeFrequency: "yearly", priority: 0.6 },
    { url: `${siteConfig.url}/join`, changeFrequency: "monthly", priority: 0.8 },
  ];

  const activityPages: MetadataRoute.Sitemap = activities.map((activity) => ({
    url: `${siteConfig.url}/activities/${activity.slug}`,
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  const festivalPages: MetadataRoute.Sitemap = festivals.filter((festival) => isIndexableFestivalSlug(festival.slug)).map((festival) => ({
    url: `${siteConfig.url}/festivals/${festival.slug}`,
    changeFrequency: festival.status === "completed" ? "yearly" : "weekly",
    priority: festival.status === "completed" ? 0.7 : 0.9,
  }));

  const festivalGalleryPages: MetadataRoute.Sitemap = festivals
    .filter((festival) => isIndexableFestivalSlug(festival.slug) && festival.gallery.length > 0)
    .map((festival) => ({
      url: `${siteConfig.url}/festivals/${festival.slug}/gallery`,
      changeFrequency: festival.status === "completed" ? "yearly" : "weekly",
      priority: festival.status === "completed" ? 0.5 : 0.7,
    }));

  const resultPages: MetadataRoute.Sitemap = festivals
    .filter((festival) => isIndexableFestivalSlug(festival.slug))
    .flatMap((festival) => festival.segments
      .filter((segment) => publishedSegmentResults(festival.results, segment).length > 0)
      .map((segment) => ({
        url: `${siteConfig.url}/festivals/${festival.slug}/results/${segment.slug}`,
        changeFrequency: "monthly" as const,
        priority: 0.6,
      })));

  const achievementPages: MetadataRoute.Sitemap = achievements.map((achievement) => ({
    url: `${siteConfig.url}/achievements/${achievement.slug}`,
    lastModified: validDate(achievement.updatedAt),
    changeFrequency: "yearly",
    priority: 0.7,
  }));

  const magazinePages: MetadataRoute.Sitemap = magazines.map((issue) => ({
    url: `${siteConfig.url}/magazines/${issue.year}`,
    changeFrequency: "yearly",
    priority: 0.7,
  }));

  const mentorPages: MetadataRoute.Sitemap = mentors.map((mentor) => ({
    url: `${siteConfig.url}/mentors/${mentor.position}`,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [...staticPages, ...activityPages, ...achievementPages, ...festivalPages, ...festivalGalleryPages, ...resultPages, ...magazinePages, ...mentorPages];
}
