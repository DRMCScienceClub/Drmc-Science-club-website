import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MentorCard } from "@/components/features/mentor-card";
import { Container } from "@/components/ui/container";
import { getPublishedHomepageMentors } from "@/lib/content/mentors";
import { mentorPositionLabels, mentorPositions, type MentorPosition } from "@/lib/mentors";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbData } from "@/lib/seo";

type Props = { params: Promise<{ position: string }> };

async function publishedMentor(position: string) {
  if (!mentorPositions.includes(position as MentorPosition)) return null;
  return (await getPublishedHomepageMentors()).find((mentor) => mentor.position === position) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const mentor = await publishedMentor((await params).position);
  if (!mentor) return { title: "Mentor not found", robots: { index: false, follow: false } };
  return {
    title: `${mentor.name} | ${mentorPositionLabels[mentor.position]}`,
    description: `Read the message from ${mentor.name}, ${mentor.role_title}.`,
    alternates: { canonical: `/mentors/${mentor.position}` },
    openGraph: { url: `/mentors/${mentor.position}` },
  };
}

export default async function MentorDetailPage({ params }: Props) {
  const mentor = await publishedMentor((await params).position);
  if (!mentor) notFound();
  return (
    <main className="bg-paper-50 py-12 sm:py-16">
      <JsonLd data={breadcrumbData([{ name: "Home", path: "/" }, { name: "Mentors", path: "/#homepage-mentors" }, { name: mentor.name, path: `/mentors/${mentor.position}` }])} />
      <Container className="max-w-[900px]">
        <Link href="/#homepage-mentors" className="inline-flex min-h-11 items-center text-sm font-bold text-teal-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-science-600">← Back to mentors</Link>
        <header className="mb-8 mt-5">
          <span className="eyebrow">OUR MENTORS</span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">A message from our {mentorPositionLabels[mentor.position]}</h1>
        </header>
        <MentorCard mentor={mentor} full />
      </Container>
    </main>
  );
}
