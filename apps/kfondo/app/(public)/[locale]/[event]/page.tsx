import { pageAlternates } from "@/i18n/urls";
import { getTranslations } from "next-intl/server";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import { getEventById } from "@/lib/db/events";
import { loadEventData } from "@/lib/event/load-event-data";
import { EventPage as EventPageView } from "@/components/event/EventPage";
import { EventShell } from "@/components/event/EventShell";
import type { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";
import { EventHeader } from "@/components/EventHeader";

/** 30일 (Next.js segment config는 리터럴만 허용) */
export const revalidate = 2592000;

type Props = {
  params: Promise<{ locale: Locale; event: string }>;
};

export async function generateStaticParams() {
  return [];
}

export default async function EventPage({ params }: Props) {
  const { locale, event: eventSlug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const event = await getEventById(eventSlug, locale);

  if (!event) {
    notFound();
  }

  const data = await loadEventData(event, { fallbackName: t("event.defaultName", { v0: event.location }) });

  return (
    <EventShell>
      <EventHeader eventTitle={data.name} eventId={eventSlug} page="event" width="max-w-3xl" />
      <EventPageView data={data} />
    </EventShell>
  );
}

export async function generateMetadata({ params }: Props, parent: ResolvingMetadata): Promise<Metadata> {
  const { locale, event: eventSlug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const event = await getEventById(eventSlug, locale);

  if (!event) {
    return {
      title: t("errors.notFoundTitle"),
      description: t("errors.notFoundDescription"),
    };
  }

  const name = event.name || t("event.defaultName", { v0: event.location });
  const title =
    locale === "en"
      ? event.meta.titleEn?.trim() || t("seo.eventTitle", { name })
      : event.meta.title;
  const description =
    locale === "en"
      ? event.meta.descriptionEn?.trim() || t("seo.eventDescription", { name })
      : event.meta.description;
  const alternates = pageAlternates(`/${eventSlug}`, locale);
  // openGraph를 따로 쓰면 상위의 미리보기 이미지가 빠지므로 이어받는다.
  const images = (await parent).openGraph?.images;
  return {
    alternates,
    title,
    description,
    openGraph: {
      url: alternates.canonical,
      locale: locale === "en" ? "en_US" : "ko_KR",
      title,
      description,
      type: "website",
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}
