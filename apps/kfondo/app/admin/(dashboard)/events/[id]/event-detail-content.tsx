"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { EventForm } from "../event-form";
import { EditionsTab } from "../editions-tab";
import { CoursesTab } from "../courses-tab";
import type { EventWithEditions } from "../types";
import { formatDateTime } from "../types";

type EventDetailContentProps = {
  event: EventWithEditions;
};

const VALID_TABS = ["basic", "editions", "courses"] as const;

export function EventDetailContent({ event }: EventDetailContentProps) {
  const searchParams = useSearchParams();
  const tabFromUrl = searchParams.get("tab");
  const initialTab =
    tabFromUrl && VALID_TABS.includes(tabFromUrl as (typeof VALID_TABS)[number])
      ? (tabFromUrl as (typeof VALID_TABS)[number])
      : "basic";
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  // 고른 탭을 주소의 ?tab=에 남겨 새로고침해도 그 탭이 열리게 한다(서버 요청 없이 주소만 바꾼다)
  const changeTab = (tab: string) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    if (tab === "basic") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    window.history.replaceState(window.history.state, "", url);
  };
  const [isBasicInfoEditing, setIsBasicInfoEditing] = useState(false);

  const createdStr = formatDateTime(event.created_at);
  const updatedStr = formatDateTime(event.updated_at);

  return (
    <div className="space-y-0">
      <div className="flex items-center gap-2 pb-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/admin/events" aria-label="목록으로">
            <ChevronLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{event.name}</h1>
          <p className="text-sm text-muted-foreground">
            {event.location} · {event.slug}
          </p>
        </div>
      </div>

      <div className="border-b border-border" />

      <Tabs value={activeTab} onValueChange={changeTab} className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
          <TabsList className="grid w-full max-w-md grid-cols-3">
            <TabsTrigger
              value="basic"
              className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              기본 정보
            </TabsTrigger>
            <TabsTrigger
              value="editions"
              className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              개최 정보
            </TabsTrigger>
            <TabsTrigger
              value="courses"
              className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              코스 정보
            </TabsTrigger>
          </TabsList>
          <div className="text-sm text-muted-foreground shrink-0">
            <div>생성: {createdStr}</div>
            <div>수정: {updatedStr}</div>
          </div>
        </div>

        <TabsContent value="basic" className="mt-4">
          <EventForm
            initialData={event}
            editMode={isBasicInfoEditing}
            onEditModeChange={setIsBasicInfoEditing}
          />
        </TabsContent>

        <TabsContent value="editions" className="mt-4">
          <EditionsTab
            eventId={event.id}
            eventSlug={event.slug}
            editions={event.event_editions}
          />
        </TabsContent>

        <TabsContent value="courses" className="mt-4">
          <CoursesTab
            eventId={event.id}
            eventSlug={event.slug}
            editions={event.event_editions}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
