import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./preview.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { EventHeader } from "@/components/EventHeader";
import type { Locale } from "@/i18n/routing";
import { getEventById } from "@/lib/db/events";
import { PreviewEventPage } from "./_components/PreviewEventPage";
import { loadPreviewData } from "./_lib/load-preview-data";

/**
 * UI 지침(docs/UI_GUIDELINES.md) 시안. 기존 대회 페이지는 건드리지 않는다.
 * 문구는 한국어로만 쓴다. 검색에 노출하지 않는다.
 */
export const revalidate = 2592000;

type Props = { params: Promise<{ locale: Locale; event: string }> };

export async function generateStaticParams() {
  return [];
}

export const metadata: Metadata = {
  title: "대회 페이지 시안 | K-Fondo",
  robots: { index: false, follow: false },
};

export default async function PreviewPage({ params }: Props) {
  const { locale, event: slug } = await params;
  setRequestLocale(locale);
  const event = await getEventById(slug, "ko");
  if (!event) notFound();

  const data = await loadPreviewData(event);

  return (
    <div className="kf-preview">
      <EventHeader eventTitle={data.name} />
      <PreviewEventPage data={data} />
    </div>
  );
}
