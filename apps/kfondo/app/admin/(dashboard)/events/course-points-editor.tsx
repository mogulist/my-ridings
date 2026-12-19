"use client";

import {
  Fragment,
  useCallback,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { ChevronDown, ChevronUp, History, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { PointKind, SegmentKind } from "@/lib/database.types";
import {
  AID_KINDS,
  AID_KIND_LABELS,
  POINT_KINDS,
  POINT_KIND_LABELS,
  POINT_KIND_SHORT,
  SEGMENT_KINDS,
  SEGMENT_KIND_LABELS,
  copyPoints,
  copySegments,
  emptyPoint,
  emptySegment,
  findPreviousPoints,
  findProfileGpx,
  insertPoint,
  parseKm,
  pointLabels,
  sortPoints,
  sortSegments,
  validatePoints,
  validateSegments,
  type DraftIssue,
  type PointDraft,
  type SegmentDraft,
} from "./course-points";
import {
  CourseProfilePicker,
  type PickerMarker,
  type PickerSegment,
} from "./course-profile-picker";
import { CoursePointsMap } from "./course-points-map";
import { useGpxSeries } from "./use-gpx-series";
import type { CourseWithPoints, EventEditionWithCourses } from "./types";

type AddMode =
  { type: "point"; kind: PointKind } | { type: "segment"; kind: SegmentKind };

const PLACEHOLDER = "placeholder:text-muted-foreground/45";

type Props = {
  course: CourseWithPoints;
  year: number;
  editions: EventEditionWithCourses[];
  /** 지금 입력칸의 거리와 GPX. 저장 전에도 검사와 프로필에 바로 쓴다 */
  courseKm: number;
  gpxUrl: string | null;
  points: PointDraft[];
  segments: SegmentDraft[];
  setPoints: Dispatch<SetStateAction<PointDraft[]>>;
  setSegments: Dispatch<SetStateAction<SegmentDraft[]>>;
  /** 저장을 눌렀을 때 오류를 칸마다 보여 준다 */
  showErrors: boolean;
};

/** 지점·구간 편집. 상태는 코스 페이지가 갖고, 저장도 페이지 저장 줄에서 한다 */
export function CoursePointsEditor({
  course,
  year,
  editions,
  courseKm,
  gpxUrl,
  points,
  segments,
  setPoints,
  setSegments,
  showErrors,
}: Props) {
  const [mode, setMode] = useState<AddMode>({ type: "point", kind: "aid" });
  const [pendingFromKm, setPendingFromKm] = useState<number | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [openKeys, setOpenKeys] = useState<Set<string>>(new Set());

  const gpx = useMemo(
    () => findProfileGpx(editions, year, course, gpxUrl),
    [editions, year, course, gpxUrl],
  );
  const gpxState = useGpxSeries(gpx?.url);
  const series = gpxState.status === "ready" ? gpxState.series : null;
  /** 프로필에 올린 km. 지도에 같은 위치를 보여 준다 */
  const [hoverKm, setHoverKm] = useState<number | null>(null);
  const previous = useMemo(
    () => findPreviousPoints(editions, year, course),
    [editions, year, course],
  );

  const labels = useMemo(() => pointLabels(points), [points]);
  const pointIssues = useMemo(
    () => validatePoints(points, courseKm),
    [points, courseKm],
  );
  const segmentIssues = useMemo(
    () => validateSegments(segments, courseKm),
    [segments, courseKm],
  );

  const issueOf = (
    list: DraftIssue[],
    key: string,
    field: DraftIssue["field"],
  ) => {
    const found = list.find((i) => i.key === key && i.field === field);
    if (!found) return null;
    return found.warning || showErrors ? found : null;
  };

  const markers: PickerMarker[] = useMemo(() => {
    let aid = 0;
    return sortPoints(points).flatMap((p) => {
      const km = parseKm(p.km);
      if (p.kind === "aid") aid++;
      if (km == null) return [];
      return [
        {
          key: p.key,
          kind: p.kind,
          short: p.kind === "aid" ? String(aid) : POINT_KIND_SHORT[p.kind],
          km,
          title: `${labels.get(p.key)} ${km}km${p.cutoff ? ` · 컷오프 ${p.cutoff}` : ""}`,
        },
      ];
    });
  }, [points, labels]);

  const pickerSegments: PickerSegment[] = useMemo(
    () =>
      segments.flatMap((s) => {
        const from = parseKm(s.from_km);
        const to = parseKm(s.to_km);
        if (from == null || to == null || to <= from) return [];
        const label = [SEGMENT_KIND_LABELS[s.kind], s.name.trim()]
          .filter(Boolean)
          .join(" · ");
        return [
          {
            key: s.key,
            kind: s.kind,
            fromKm: from,
            toKm: to,
            title: `${label} ${from}~${to}km`,
          },
        ];
      }),
    [segments],
  );

  function updatePoint(key: string, patch: Partial<PointDraft>) {
    setPoints((prev) =>
      prev.map((p) => (p.key === key ? { ...p, ...patch } : p)),
    );
  }
  function updateSegment(key: string, patch: Partial<SegmentDraft>) {
    setSegments((prev) =>
      prev.map((s) => (s.key === key ? { ...s, ...patch } : s)),
    );
  }
  function toggleOpen(key: string) {
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function addPoint(kind: PointKind, km = "") {
    const draft = emptyPoint(kind, km);
    setPoints((prev) => (km ? insertPoint(prev, draft) : [...prev, draft]));
    setFocusKey(draft.key);
  }
  function addSegment(kind: SegmentKind, fromKm = "", toKm = "") {
    const draft = emptySegment(kind, fromKm, toKm);
    setSegments((prev) => sortSegments([...prev, draft]));
    setFocusKey(draft.key);
  }

  function chooseMode(next: AddMode) {
    setMode(next);
    setPendingFromKm(null);
    setSelectedKey(null);
  }

  function pickKm(km: number) {
    const moving = points.find((p) => p.key === selectedKey);
    if (moving) {
      // 옮긴 지점도 km 순서 자리로 보내 번호와 프로필 순서를 맞춘다
      setPoints((prev) =>
        insertPoint(
          prev.filter((p) => p.key !== moving.key),
          { ...moving, km: String(km) },
        ),
      );
      setSelectedKey(null);
      return;
    }
    if (mode.type === "point") {
      addPoint(mode.kind, String(km));
      return;
    }
    if (pendingFromKm == null) {
      setPendingFromKm(km);
      return;
    }
    const [from, to] =
      pendingFromKm < km ? [pendingFromKm, km] : [km, pendingFromKm];
    setPendingFromKm(null);
    if (to > from) addSegment(mode.kind, String(from), String(to));
  }

  function loadPrevious() {
    if (!previous) return;
    setPoints(copyPoints(previous.points));
    setSegments(copySegments(previous.segments));
    toast.success(
      `${previous.year}년 지점·구간을 불러왔습니다. 확인 후 저장하세요.`,
    );
  }

  const selectMarker = useCallback((key: string | null) => {
    setSelectedKey(key);
    setPendingFromKm(null);
  }, []);

  const selectedPoint = points.find((p) => p.key === selectedKey);
  const hint = selectedPoint
    ? `프로필이나 지도의 코스 선을 누르면 ${labels.get(selectedPoint.key)}이(가) 그 km로 옮겨집니다.`
    : mode.type === "segment"
      ? pendingFromKm == null
        ? `${SEGMENT_KIND_LABELS[mode.kind]} 시작 지점을 프로필이나 지도에서 누르세요.`
        : `시작 ${pendingFromKm}km. 끝 지점을 누르세요.`
      : `프로필이나 지도의 코스 선을 누르면 그 km에 ${POINT_KIND_LABELS[mode.kind]}이(가) 추가됩니다. 표시를 누르면 위치를 옮길 수 있습니다.`;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(380px,38%)]">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">
            추가할 종류
          </span>
          {POINT_KINDS.map((kind) => (
            <Button
              key={kind}
              type="button"
              size="sm"
              variant={
                mode.type === "point" && mode.kind === kind
                  ? "default"
                  : "outline"
              }
              className="h-7 px-2.5 text-xs"
              onClick={() => chooseMode({ type: "point", kind })}
            >
              {POINT_KIND_LABELS[kind]}
            </Button>
          ))}
          <span className="mx-1 h-5 w-px bg-border" />
          {SEGMENT_KINDS.map((kind) => (
            <Button
              key={kind}
              type="button"
              size="sm"
              variant={
                mode.type === "segment" && mode.kind === kind
                  ? "default"
                  : "outline"
              }
              className="h-7 px-2.5 text-xs"
              onClick={() => chooseMode({ type: "segment", kind })}
            >
              {SEGMENT_KIND_LABELS[kind]}
            </Button>
          ))}
        </div>

        <CourseProfilePicker
          gpxYear={gpx?.year ?? null}
          gpxState={gpxState}
          onHover={setHoverKm}
          year={year}
          markers={markers}
          segments={pickerSegments}
          pendingFromKm={pendingFromKm}
          selectedKey={selectedKey}
          onPick={pickKm}
          onSelect={selectMarker}
        />
        <div className="flex min-h-7 flex-wrap items-center gap-2 text-xs">
          <span
            className={
              selectedPoint || pendingFromKm != null
                ? "font-medium text-primary"
                : "text-muted-foreground"
            }
          >
            {hint}
          </span>
          {selectedPoint || pendingFromKm != null ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => {
                setSelectedKey(null);
                setPendingFromKm(null);
              }}
            >
              취소
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {previous && points.length + segments.length === 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadPrevious}
            >
              <History className="mr-1 h-4 w-4" />
              {previous.year}년 지점·구간 불러오기
            </Button>
          ) : null}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">지점 {points.length}개</h3>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                addPoint(mode.type === "point" ? mode.kind : "aid")
              }
            >
              <Plus className="mr-1 h-4 w-4" />줄 추가
            </Button>
          </div>
          {points.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
              지점이 없습니다. 프로필을 누르거나 줄 추가로 넣으세요.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr className="text-left">
                    <th className="px-2 py-1.5 font-medium">표시</th>
                    <th className="px-2 py-1.5 font-medium">종류</th>
                    <th className="px-2 py-1.5 font-medium">km</th>
                    <th className="px-2 py-1.5 font-medium">지명·이름</th>
                    <th className="px-2 py-1.5 font-medium">보급</th>
                    <th className="px-2 py-1.5 font-medium">컷오프</th>
                    <th className="px-2 py-1.5 font-medium">메모</th>
                    <th className="w-[72px] px-2 py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => {
                    const kmIssue = issueOf(pointIssues, p.key, "km");
                    const cutoffIssue = issueOf(pointIssues, p.key, "cutoff");
                    const nameIssue = issueOf(pointIssues, p.key, "name");
                    const open = openKeys.has(p.key);
                    const selected = p.key === selectedKey;
                    // "1보급소"처럼 번호·종류만. 입력칸 이름이 입력 중에 바뀌지 않게 지명은 뺀다
                    const head = labels.get(p.key)?.split(" · ")[0] ?? "";
                    return (
                      <Fragment key={p.key}>
                        <tr
                          className={cn(
                            "border-t align-top",
                            selected && "bg-primary/5",
                          )}
                        >
                          <td className="whitespace-nowrap px-2 py-1.5 pt-3 text-xs font-medium">
                            <button
                              type="button"
                              className="text-left hover:underline"
                              title="프로필에서 위치 옮기기"
                              onClick={() =>
                                setSelectedKey(selected ? null : p.key)
                              }
                            >
                              {head}
                            </button>
                          </td>
                          <td className="px-2 py-1.5">
                            <Select
                              value={p.kind}
                              onValueChange={(v) => {
                                const kind = v as PointKind;
                                updatePoint(p.key, {
                                  kind,
                                  aid_kind:
                                    kind === "aid" && !p.aid_kind
                                      ? "snack"
                                      : p.aid_kind,
                                });
                              }}
                            >
                              <SelectTrigger
                                className="h-8 w-[104px] text-xs"
                                aria-label="지점 종류"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {POINT_KINDS.map((k) => (
                                  <SelectItem key={k} value={k}>
                                    {POINT_KIND_LABELS[k]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-2 py-1.5">
                            <Input
                              aria-label={`${head} km`}
                              inputMode="decimal"
                              value={p.km}
                              onChange={(e) =>
                                updatePoint(p.key, { km: e.target.value })
                              }
                              onBlur={() =>
                                setPoints((prev) => sortPoints(prev))
                              }
                              className={cn(
                                "h-8 w-[76px]",
                                kmIssue &&
                                  !kmIssue.warning &&
                                  "border-destructive",
                              )}
                            />
                            <Issue issue={kmIssue} />
                          </td>
                          <td className="px-2 py-1.5">
                            <Input
                              aria-label={`${head} 지명`}
                              autoFocus={focusKey === p.key}
                              value={p.name}
                              onChange={(e) =>
                                updatePoint(p.key, { name: e.target.value })
                              }
                              placeholder={
                                p.kind === "aid"
                                  ? "예: 안동호 보트 선착장"
                                  : "선택"
                              }
                              className={cn("h-8 min-w-[160px]", PLACEHOLDER)}
                            />
                            <Issue issue={nameIssue} />
                          </td>
                          <td className="px-2 py-1.5">
                            {p.kind === "aid" ? (
                              <Select
                                value={p.aid_kind || "none"}
                                onValueChange={(v) =>
                                  updatePoint(p.key, {
                                    aid_kind:
                                      v === "none"
                                        ? ""
                                        : (v as PointDraft["aid_kind"]),
                                  })
                                }
                              >
                                <SelectTrigger
                                  className="h-8 w-[80px] text-xs"
                                  aria-label="보급 종류"
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">미정</SelectItem>
                                  {AID_KINDS.map((k) => (
                                    <SelectItem key={k} value={k}>
                                      {AID_KIND_LABELS[k]}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className="block pt-1.5 text-xs text-muted-foreground/60">
                                —
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-1.5">
                            <Input
                              aria-label={`${head} 컷오프`}
                              value={p.cutoff}
                              onChange={(e) =>
                                updatePoint(p.key, { cutoff: e.target.value })
                              }
                              placeholder="예: 10:30"
                              className={cn(
                                "h-8 w-[76px]",
                                PLACEHOLDER,
                                cutoffIssue &&
                                  !cutoffIssue.warning &&
                                  "border-destructive",
                              )}
                            />
                            <Issue issue={cutoffIssue} />
                          </td>
                          <td className="px-2 py-1.5">
                            <Input
                              aria-label={`${head} 메모`}
                              value={p.note}
                              onChange={(e) =>
                                updatePoint(p.key, { note: e.target.value })
                              }
                              placeholder="선택"
                              className={cn("h-8 min-w-[140px]", PLACEHOLDER)}
                            />
                          </td>
                          <td className="whitespace-nowrap px-1 py-1.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              aria-label={
                                open ? "영어·출처 닫기" : "영어·출처 열기"
                              }
                              onClick={() => toggleOpen(p.key)}
                            >
                              {open ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                              aria-label={`${head} 삭제`}
                              onClick={() =>
                                setPoints((prev) =>
                                  prev.filter((d) => d.key !== p.key),
                                )
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                        {open ? (
                          <tr
                            className={cn(
                              "bg-muted/10",
                              selected && "bg-primary/5",
                            )}
                          >
                            <td />
                            <td colSpan={7} className="px-2 pb-2">
                              <EnglishRow
                                nameEn={p.name_en}
                                noteEn={p.note_en}
                                sourceUrl={p.source_url}
                                onChange={(patch) => updatePoint(p.key, patch)}
                              />
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">구간 {segments.length}개</h3>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                addSegment(mode.type === "segment" ? mode.kind : "kom")
              }
            >
              <Plus className="mr-1 h-4 w-4" />줄 추가
            </Button>
          </div>
          {segments.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
              KOM·계측 구간이 없습니다. 위에서 구간 종류를 고르고 프로필에서
              시작과 끝을 누르세요.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr className="text-left">
                    <th className="px-2 py-1.5 font-medium">종류</th>
                    <th className="px-2 py-1.5 font-medium">시작 km</th>
                    <th className="px-2 py-1.5 font-medium">끝 km</th>
                    <th className="px-2 py-1.5 font-medium">이름</th>
                    <th className="px-2 py-1.5 font-medium">메모</th>
                    <th className="w-[72px] px-2 py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {segments.map((s) => {
                    const fromIssue = issueOf(segmentIssues, s.key, "from_km");
                    const toIssue = issueOf(segmentIssues, s.key, "to_km");
                    const open = openKeys.has(s.key);
                    return (
                      <Fragment key={s.key}>
                        <tr className="border-t align-top">
                          <td className="px-2 py-1.5">
                            <Select
                              value={s.kind}
                              onValueChange={(v) =>
                                updateSegment(s.key, { kind: v as SegmentKind })
                              }
                            >
                              <SelectTrigger
                                className="h-8 w-[112px] text-xs"
                                aria-label="구간 종류"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {SEGMENT_KINDS.map((k) => (
                                  <SelectItem key={k} value={k}>
                                    {SEGMENT_KIND_LABELS[k]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-2 py-1.5">
                            <Input
                              aria-label="구간 시작 km"
                              inputMode="decimal"
                              value={s.from_km}
                              onChange={(e) =>
                                updateSegment(s.key, {
                                  from_km: e.target.value,
                                })
                              }
                              onBlur={() =>
                                setSegments((prev) => sortSegments(prev))
                              }
                              className={cn(
                                "h-8 w-[76px]",
                                fromIssue &&
                                  !fromIssue.warning &&
                                  "border-destructive",
                              )}
                            />
                            <Issue issue={fromIssue} />
                          </td>
                          <td className="px-2 py-1.5">
                            <Input
                              aria-label="구간 끝 km"
                              inputMode="decimal"
                              value={s.to_km}
                              onChange={(e) =>
                                updateSegment(s.key, { to_km: e.target.value })
                              }
                              className={cn(
                                "h-8 w-[76px]",
                                toIssue &&
                                  !toIssue.warning &&
                                  "border-destructive",
                              )}
                            />
                            <Issue issue={toIssue} />
                          </td>
                          <td className="px-2 py-1.5">
                            <Input
                              aria-label="구간 이름"
                              autoFocus={focusKey === s.key}
                              value={s.name}
                              onChange={(e) =>
                                updateSegment(s.key, { name: e.target.value })
                              }
                              placeholder="예: 구룡령"
                              className={cn("h-8 min-w-[160px]", PLACEHOLDER)}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <Input
                              aria-label="구간 메모"
                              value={s.note}
                              onChange={(e) =>
                                updateSegment(s.key, { note: e.target.value })
                              }
                              placeholder="선택"
                              className={cn("h-8 min-w-[140px]", PLACEHOLDER)}
                            />
                          </td>
                          <td className="whitespace-nowrap px-1 py-1.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              aria-label={
                                open ? "영어·출처 닫기" : "영어·출처 열기"
                              }
                              onClick={() => toggleOpen(s.key)}
                            >
                              {open ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                              aria-label="구간 삭제"
                              onClick={() =>
                                setSegments((prev) =>
                                  prev.filter((d) => d.key !== s.key),
                                )
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                        {open ? (
                          <tr className="bg-muted/10">
                            <td colSpan={6} className="px-2 pb-2">
                              <EnglishRow
                                nameEn={s.name_en}
                                noteEn={s.note_en}
                                sourceUrl={s.source_url}
                                onChange={(patch) =>
                                  updateSegment(s.key, patch)
                                }
                              />
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 오른쪽 지도: 표를 내려도 따라온다 */}
      <div className="h-[420px] xl:sticky xl:top-4 xl:h-[min(calc(100dvh-9rem),760px)] xl:self-start">
        <CoursePointsMap
          series={series}
          markers={markers}
          segments={pickerSegments}
          hasManualStart={points.some(
            (p) => p.kind === "start" && parseKm(p.km) != null,
          )}
          hasManualFinish={points.some(
            (p) => p.kind === "finish" && parseKm(p.km) != null,
          )}
          selectedKey={selectedKey}
          hoverKm={hoverKm}
          pendingFromKm={pendingFromKm}
          onPick={pickKm}
          onSelect={selectMarker}
          onFarClick={() => toast.info("코스 선 가까이를 누르세요.")}
        />
      </div>
    </div>
  );
}

function Issue({ issue }: { issue: DraftIssue | null }) {
  if (!issue) return null;
  return (
    <p
      className={cn(
        "mt-0.5 text-[11px]",
        issue.warning ? "text-amber-600" : "text-destructive",
      )}
    >
      {issue.message}
    </p>
  );
}

/** 영어 이름·메모와 출처. 펼쳤을 때만 보인다 */
function EnglishRow({
  nameEn,
  noteEn,
  sourceUrl,
  onChange,
}: {
  nameEn: string;
  noteEn: string;
  sourceUrl: string;
  onChange: (patch: {
    name_en?: string;
    note_en?: string;
    source_url?: string;
  }) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      <Input
        aria-label="영어 이름"
        lang="en"
        value={nameEn}
        onChange={(e) => onChange({ name_en: e.target.value })}
        placeholder="영어 이름 (비우면 한국어)"
        className={cn("h-8", PLACEHOLDER)}
      />
      <Input
        aria-label="영어 메모"
        lang="en"
        value={noteEn}
        onChange={(e) => onChange({ note_en: e.target.value })}
        placeholder="영어 메모"
        className={cn("h-8", PLACEHOLDER)}
      />
      <Input
        aria-label="출처 URL"
        type="url"
        value={sourceUrl}
        onChange={(e) => onChange({ source_url: e.target.value })}
        placeholder="출처 URL (주최 측 안내)"
        className={cn("h-8", PLACEHOLDER)}
      />
    </div>
  );
}
