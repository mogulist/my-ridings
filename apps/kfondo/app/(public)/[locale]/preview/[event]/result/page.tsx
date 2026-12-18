import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { EventHeader } from "@/components/EventHeader";
import type { Locale } from "@/i18n/routing";
import { getFindByRecordData, timeToMilliseconds, type FindByRecordScope } from "@/lib/find-by-record-data";
import { courseHasOnlyKomRecords } from "@/lib/record-scope";
import { RECORDS_REVALIDATE_SECONDS } from "@/lib/records-cache";
import { ResultPage, type OtherYear } from "../_components/ResultPage";
import { loadPreviewData } from "../_lib/load-preview-data";

/**
 * 시안의 기록 결과 페이지. 순위 숫자는 기존 결과 화면과 같은 함수(getFindByRecordData)로 계산한다.
 * 실제로 적용할 때는 기존 find-by-record 결과 주소를 그대로 쓴다(블로그 링크와 OG 이미지가 그 주소에 붙어 있다).
 */
export const metadata: Metadata = {
  title: "기록 결과 시안 | K-Fondo",
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ locale: Locale; event: string }>;
  searchParams: Promise<{ course?: string; year?: string; time?: string; scope?: string }>;
};

export default async function PreviewResultPage({ params, searchParams }: Props) {
  const { locale, event: eventId } = await params;
  const { course: courseId, year, time, scope } = await searchParams;
  setRequestLocale(locale);
  if (!courseId || !year || !time) redirect(`/preview/${eventId}#find`);

  const requested: FindByRecordScope = scope === "kom" ? "kom" : "full";
  const data = await getFindByRecordData(eventId, courseId, year, time, requested, "ko");
  if (!data) notFound();

  const { event } = data;
  const preview = await loadPreviewData(event, { profiles: false });
  const edition = preview.editions.find((e) => e.year === Number(year));
  const course = edition?.courses.find((c) => c.id === courseId);
  if (!edition || !course) notFound();

  const yearDetail = event.yearDetails[Number(year)];
  const sortedUrl =
    data.recordScope === "kom" ? yearDetail.komSortedRecordsBlobUrl : yearDetail.sortedRecordsBlobUrl;
  const myMs = timeToMilliseconds(data.parsedTime);

  // 같은 시간이었다면 다른 해에는 몇 위였는지
  const otherYears: OtherYear[] = [];
  if (data.recordScope === "full") {
    for (const e of preview.editions) {
      if (e.year === edition.year) continue;
      const c = e.courses.find((x) => x.id === courseId);
      if (!c) continue;
      const cell = preview.trend[courseId]?.find((t) => t.year === e.year);
      if (cell?.cancelled) {
        otherYears.push({ year: e.year, cancelled: true });
        continue;
      }
      if (!e.sortedRecordsBlobUrl) continue;
      try {
        const res = await fetch(e.sortedRecordsBlobUrl, {
          next: { revalidate: RECORDS_REVALIDATE_SECONDS, tags: [`event-${eventId}`] },
        });
        if (!res.ok) continue;
        const arr: number[] = ((await res.json()) as Record<string, number[]>)[c.sortedKey] ?? [];
        if (arr.length === 0) continue;
        const ahead = arr.filter((v) => v < myMs).length;
        otherYears.push({ year: e.year, rank: ahead + 1, finishers: arr.length, pct: (ahead / arr.length) * 100 });
      } catch {
        // 한 해를 못 읽으면 그 해만 뺀다
      }
    }
  }

  const eventName = event.name || `${event.location} 그란폰도`;

  return (
    <>
      <EventHeader eventTitle={eventName} />
      <ResultPage
        eventId={eventId}
        eventName={eventName}
        course={course}
        year={edition.year}
        time={time}
        recordScope={data.recordScope}
        card={{
          year,
          eventName,
          eventDate: data.eventDate,
          parsedTime: data.parsedTime,
          isKomScope: data.recordScope === "kom",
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
        myMs={myMs}
        recordsAround={data.recordsAround}
        edition={edition}
        sortedUrl={sortedUrl}
        trend={preview.trend}
        otherYears={otherYears}
      />
    </>
  );
}
