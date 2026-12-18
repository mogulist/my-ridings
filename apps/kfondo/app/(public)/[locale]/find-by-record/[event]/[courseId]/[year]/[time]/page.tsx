import { courseHasOnlyKomRecords } from "@/lib/record-scope";
import { redirect } from "@/i18n/navigation";
import { getEventById } from "@/lib/db/events";
import { localePath, pageAlternates, SITE_URL } from "@/i18n/urls";
import { getTranslations } from "next-intl/server";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { EventHeader } from "@/components/EventHeader";
import { EventShell } from "@/components/event/EventShell";
import { ResultPage as ResultView } from "@/components/event/ResultPage";
import { generateFindRecordMetadata } from "@/lib/metadata";
import { getFindByRecordData, type FindByRecordScope, timeToMilliseconds } from "@/lib/find-by-record-data";
import { loadEventData } from "@/lib/event/load-event-data";
import { resultPath } from "@/lib/event/routes";
import TrackResultViewed from "./TrackResultViewed";

type Props = {
  params: Promise<{ locale: Locale; event: string; courseId: string; year: string; time: string }>;
  searchParams: Promise<{ scope?: string }>;
};

const parseScope = (scope?: string): FindByRecordScope => (scope === "kom" ? "kom" : "full");

/**
 * 기록 결과. 주소(블로그 링크·OG 이미지)는 그대로 두고 화면만 순위 카드 중심으로 바꿨다.
 * 다른 연도 순위는 브라우저에서 계산한다(이 페이지는 ?scope 때문에 요청마다 그려진다).
 */
const ResultPage = async (props: Props) => {
  const { locale, event: eventId, courseId, year, time } = await props.params;
  const { scope } = await props.searchParams;
  setRequestLocale(locale);
  const t = await getTranslations();
  const requestedScope = parseScope(scope);

  if (requestedScope === "full") {
    const event = await getEventById(eventId, locale);
    if (courseHasOnlyKomRecords(event?.yearDetails[Number(year)], courseId)) {
      // 공식 자료가 KOM 구간 기록만 있는 해: 같은 시간을 KOM 기록으로 본다
      redirect({ href: resultPath(eventId, courseId, year, time, "kom"), locale });
    }
  }

  const data = await getFindByRecordData(eventId, courseId, year, time, requestedScope, locale);
  if (!data) notFound();

  const { event, recordScope } = data;
  const eventName = event.name || t("event.defaultName", { v0: event.location });
  const eventData = await loadEventData(event, { profiles: false, trend: false, fallbackName: eventName });
  const edition = eventData.editions.find((e) => e.year === Number(year));
  const course = edition?.courses.find((c) => c.id === courseId);
  if (!edition || !course) notFound();

  const yearDetail = event.yearDetails[Number(year)];
  const sortedUrl = recordScope === "kom" ? yearDetail.komSortedRecordsBlobUrl : yearDetail.sortedRecordsBlobUrl;

  return (
    <EventShell>
      <TrackResultViewed eventId={eventId} courseId={courseId} year={year} time={time} recordScope={recordScope} />
      <EventHeader eventTitle={eventName} eventId={eventId} page="result" width="max-w-2xl" />
      <ResultView
        eventId={eventId}
        eventName={eventName}
        course={course}
        year={edition.year}
        time={time}
        recordScope={recordScope}
        card={{
          year,
          eventName,
          eventDate: data.eventDate,
          parsedTime: data.parsedTime,
          isKomScope: recordScope === "kom",
          komOnly: courseHasOnlyKomRecords(yearDetail, courseId),
          courseInfo: data.courseInfo,
          rank: data.rank,
          percentile: data.percentile,
          percentileByParticipants: data.percentileByParticipants,
          totalParticipants: data.totalParticipants,
          finishers: data.finishers,
          rankMale: data.rankMale,
          rankFemale: data.rankFemale,
          finishersMale: data.finishersMale,
          finishersFemale: data.finishersFemale,
        }}
        myMs={timeToMilliseconds(data.parsedTime)}
        recordsAround={data.recordsAround}
        edition={edition}
        sortedUrl={sortedUrl}
        trend={eventData.trend}
        editions={eventData.editions}
      />
    </EventShell>
  );
};

const generateMetadata = async ({ params, searchParams }: Props): Promise<Metadata> => {
  const { locale, event: eventId, courseId, year, time } = await params;
  setRequestLocale(locale);
  const { scope } = await searchParams;
  const recordScope = parseScope(scope);
  const base = await generateFindRecordMetadata({
    eventId,
    courseId,
    year,
    locale,
  });

  // 페이지별 URL 설정 (Facebook이 og:url을 기준으로 OG 이미지를 가져옴)
  const pageUrl = new URL(
    `${SITE_URL}${localePath(`/find-by-record/${eventId}/${courseId}/${year}/${time}`, locale)}`,
  );
  if (recordScope === "kom") {
    pageUrl.searchParams.set("scope", "kom");
  }

  return {
    ...base,
    alternates: {
      ...pageAlternates(pageUrl.pathname + pageUrl.search, locale),
    },
    openGraph: {
      ...base.openGraph,
      url: pageUrl.toString(),
    },
    twitter: {
      ...base.twitter,
      card: "summary_large_image" as const,
    },
  };
};

export default ResultPage;
export { generateMetadata };
