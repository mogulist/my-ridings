import { localizeEvent } from "@/i18n/content";
import type { Locale } from "@/i18n/routing";
/**
 * events 데이터 조회 함수
 * Supabase 필수 (폴백 제거됨)
 */

import { supabase, isSupabaseEnabled, createTaggedSupabase } from "../supabase";
import type { Event, EventYearDetail, RaceCategory } from "../types";
import type {
  EventRow,
  EventEditionRow,
  CourseRow,
  CoursePointRow,
  CourseSegmentRow,
} from "../database.types";

// DB Row들을 조합하여 Event 객체로 변환
type EventWithRelations = EventRow & {
  event_editions: (EventEditionRow & {
    // 지점·구간은 대회 단건 조회에서만 함께 불러온다
    courses: (CourseRow & {
      course_points?: CoursePointRow[];
      course_segments?: CourseSegmentRow[];
    })[];
  })[];
};

const text = (v: string | null) => v?.trim() || undefined;

function mapPoint(row: CoursePointRow) {
  return {
    id: row.id,
    kind: row.kind,
    km: row.km,
    name: text(row.name),
    nameEn: text(row.name_en),
    aidKind: row.aid_kind ?? undefined,
    cutoff: text(row.cutoff),
    note: text(row.note),
    noteEn: text(row.note_en),
    sourceUrl: text(row.source_url),
  };
}

function mapSegment(row: CourseSegmentRow) {
  return {
    id: row.id,
    kind: row.kind,
    fromKm: row.from_km,
    toKm: row.to_km,
    name: text(row.name),
    nameEn: text(row.name_en),
    note: text(row.note),
    noteEn: text(row.note_en),
    sourceUrl: text(row.source_url),
  };
}

function mapRowToEvent(row: EventWithRelations): Event {
  // yearDetails 객체 재구성
  const yearDetails: Record<number, EventYearDetail> = {};

  if (row.event_editions) {
    row.event_editions.forEach((edition) => {
      const COURSE_TYPE_ORDER: Record<string, number> = {
        granfondo: 0,
        mediofondo: 1,
        "challenge-a": 0,
        "challenge-b": 1,
        road: 0,
        mtb: 1,
        single: 0,
        rally: 0,
      };

      const courses: RaceCategory[] = (
        edition.courses?.map((course) => ({
          id: course.course_type,
          name: course.name,
          nameEn: course.name_en ?? undefined,
          distance: course.distance,
          elevation: course.elevation,
          registered: course.registered_count,
          officialSiteUrl: course.official_site_url?.trim() || undefined,
          stravaUrl: course.strava_url?.trim() || undefined,
          rideWithGpsUrl: course.ride_with_gps_url?.trim() || undefined,
          gpxBlobUrl: course.gpx_blob_url?.trim() || undefined,
          hasKom: course.has_kom === true,
          points: course.course_points
            ? [...course.course_points].sort((a, b) => a.km - b.km).map(mapPoint)
            : undefined,
          segments: course.course_segments
            ? [...course.course_segments].sort((a, b) => a.from_km - b.from_km).map(mapSegment)
            : undefined,
        })) || []
      ).sort((a, b) => (COURSE_TYPE_ORDER[a.id] ?? 99) - (COURSE_TYPE_ORDER[b.id] ?? 99));

      yearDetails[edition.year] = {
        year: edition.year,
        date: edition.date.replace(/-/g, "."), // YYYY-MM-DD -> YYYY.MM.DD
        status: edition.status as any,
        url: edition.url || undefined,
        recordsBlobUrl: edition.records_blob_url || undefined,
        sortedRecordsBlobUrl: edition.sorted_records_blob_url || undefined,
        komRecordsBlobUrl: edition.kom_records_blob_url || undefined,
        komSortedRecordsBlobUrl: edition.kom_sorted_records_blob_url || undefined,
        comment: edition.comment || undefined,
        commentEn: edition.comment_en || undefined,
        notice: edition.notice || undefined,
        noticeEn: edition.notice_en || undefined,
        courses: courses,
        totalRegistered: courses.reduce((sum, c) => sum + (c.registered || 0), 0),
      };
    });
  }

  return {
    id: row.slug, // 프론트엔드 id는 slug를 사용
    location: row.location,
    name: row.name,
    nameEn: row.name_en ?? undefined,
    locationEn: row.location_en ?? undefined,
    commentEn: row.comment_en ?? undefined,
    years: row.event_editions?.map((e) => e.year).sort((a, b) => a - b) || [],
    color: {
      from: row.color_from,
      to: row.color_to,
    },
    status: "ready", // 기본값 (개별 연도 상태 참조)
    meta: {
      title: row.meta_title,
      titleEn: row.meta_title_en ?? undefined,
      description: row.meta_description,
      descriptionEn: row.meta_description_en ?? undefined,
      image: row.meta_image,
    },
    comment: row.comment || undefined,
    yearDetails: yearDetails,
  };
}

/**
 * 모든 이벤트 조회
 * @returns Event[] - 이벤트 배열
 */
export async function getAllEvents(locale: Locale = "ko"): Promise<Event[]> {
  if (!isSupabaseEnabled() || !supabase) {
    throw new Error(
      "[events] Supabase가 설정되지 않았습니다. NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_ANON_KEY를 확인하세요.",
    );
  }

  // 3중 조인 쿼리
  const { data, error } = await supabase.from("events").select("*, event_editions(*, courses(*))");

  if (error) {
    throw new Error(`[events] Supabase 조회 실패: ${error.message}`);
  }

  if (!data || data.length === 0) {
    console.warn("[events] DB에 이벤트 데이터가 없습니다.");
    return [];
  }

  console.log(`[events] ✅ Supabase에서 ${data.length}개 이벤트 로드`);
  // @ts-ignore: Supabase 조인 타입 추론 한계로 인해 무시 (실제 런타임 데이터 구조는 맞음)
  return data.map((row) => localizeEvent(mapRowToEvent(row as EventWithRelations), locale));
}

/**
 * ID(Slug)로 단일 이벤트 조회
 * @param eventSlug - 이벤트 ID (slug, 예: muju)
 * @returns Event | undefined
 */
export async function getEventById(
  eventSlug: string,
  locale: Locale = "ko",
): Promise<Event | undefined> {
  // 이 조회를 거치는 대회·코스·기록 페이지가 대회 태그로 갱신된다. 기록 파일이 없는 대회도 마찬가지.
  const client = createTaggedSupabase([`event-${eventSlug}`]);
  if (!client) {
    throw new Error(`[events] Supabase가 설정되지 않았습니다. "${eventSlug}" 조회 불가.`);
  }

  const { data, error } = await client
    .from("events")
    .select("*, event_editions(*, courses(*, course_points(*), course_segments(*)))")
    .eq("slug", eventSlug) // id 대신 slug로 조회
    .single();

  if (error) {
    // PGRST116: .single()이 0개(또는 2개 이상) row를 찾은 경우 -> 정말로 존재하지 않는 이벤트 (정상 404)
    if (error.code === "PGRST116") {
      console.warn(`[events] "${eventSlug}" 이벤트를 찾을 수 없습니다 (PGRST116).`);
      return undefined;
    }

    // 그 외 에러(네트워크/DB/인증 장애 등)는 일시적 장애일 수 있으므로 404로 처리하지 않고 throw 한다.
    // 이 페이지는 30일 ISR 캐시가 걸려 있어, 여기서 undefined를 반환하면 일시적 장애가
    // notFound()로 이어져 최대 30일간 캐시된 404로 굳어버릴 수 있다.
    console.error(
      `[events] "${eventSlug}" 조회 실패 (일시적 장애 가능성, 404로 처리하지 않음):`,
      error.message,
    );
    throw new Error(`[events] "${eventSlug}" Supabase 조회 실패: ${error.message}`);
  }

  if (!data) {
    return undefined;
  }

  console.log(`[events] ✅ Supabase에서 "${eventSlug}" 로드`);
  // @ts-ignore
  return localizeEvent(mapRowToEvent(data as EventWithRelations), locale);
}
