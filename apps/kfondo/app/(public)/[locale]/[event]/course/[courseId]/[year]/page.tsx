import type { Metadata } from "next";
import { type CourseRouteParams, courseMetadata, renderCoursePage } from "../course-route";

/** 그해 코스. 30일 (Next.js segment config는 리터럴만 허용) */
export const revalidate = 2592000;

type Props = { params: Promise<Required<CourseRouteParams>> };

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return courseMetadata(await params);
}

export default async function CourseYearPage({ params }: Props) {
  return renderCoursePage(await params);
}
