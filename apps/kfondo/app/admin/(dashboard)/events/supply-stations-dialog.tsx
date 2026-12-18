"use client";

import { useMemo, useState } from "react";
import { Languages, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createClient } from "@/lib/supabase/client";
import { suggestEnglishAction } from "@/app/actions/suggest-english";
import type { SupplyKind } from "@/lib/database.types";
import {
  SUPPLY_KIND_LABELS,
  applyEnglish,
  collectEnglishItems,
  copyAsDrafts,
  emptyDraft,
  findPreviousSupplies,
  findProfileGpx,
  insertByKm,
  planSave,
  sortByKm,
  toDraft,
  validateDrafts,
  type SupplyDraft,
} from "./supply-stations";
import { SupplyProfile } from "./supply-profile";
import type { CourseWithSupplies, EventEditionWithCourses } from "./types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editions: EventEditionWithCourses[];
  /** 편집할 코스와 그 코스의 연도 */
  target: { course: CourseWithSupplies; year: number } | null;
  onSaved: () => Promise<void> | void;
};

export function SupplyStationsDialog({
  open,
  onOpenChange,
  editions,
  target,
  onSaved,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[85dvh] min-h-0 max-w-3xl flex-col gap-4 overflow-hidden">
        {/* 창을 닫으면 내용이 사라지므로, 열 때마다 저장된 값으로 새로 시작한다 */}
        {target ? (
          <SupplyEditor
            key={target.course.id}
            course={target.course}
            year={target.year}
            editions={editions}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function SupplyEditor({
  course,
  year,
  editions,
  onClose,
  onSaved,
}: {
  course: CourseWithSupplies;
  year: number;
  editions: EventEditionWithCourses[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const existing = useMemo(() => course.course_supply_stations ?? [], [course]);
  const [drafts, setDrafts] = useState<SupplyDraft[]>(() =>
    sortByKm(existing).map(toDraft),
  );
  const [saving, setSaving] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  /** 프로필 클릭으로 위치를 옮길 줄 */
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  /** 프로필로 새로 넣은 줄. 이름 칸에 바로 입력하게 한다 */
  const [focusKey, setFocusKey] = useState<string | null>(null);

  const gpx = useMemo(
    () => findProfileGpx(editions, year, course),
    [editions, year, course],
  );
  const markers = useMemo(
    () =>
      drafts.flatMap((d, i) =>
        d.km.trim() !== "" && Number.isFinite(Number(d.km))
          ? [{ key: d.key, number: i + 1, km: Number(d.km) }]
          : [],
      ),
    [drafts],
  );

  function pickKm(km: number) {
    const value = String(km);
    const moving = drafts.find((d) => d.key === selectedKey);
    if (moving) {
      // 옮긴 줄도 km 순서 자리로 보내 번호와 프로필 순서를 맞춘다
      setDrafts((prev) =>
        insertByKm(
          prev.filter((d) => d.key !== moving.key),
          { ...moving, km: value },
        ),
      );
      setSelectedKey(null);
      return;
    }
    const draft = { ...emptyDraft(), km: value };
    setDrafts((prev) => insertByKm(prev, draft));
    setFocusKey(draft.key);
  }

  const previous = useMemo(
    () => findPreviousSupplies(editions, year, course),
    [editions, year, course],
  );

  const issues = useMemo(
    () => validateDrafts(drafts, course.distance),
    [drafts, course.distance],
  );
  const errors = issues.filter((i) => !i.warning);

  function update(key: string, patch: Partial<SupplyDraft>) {
    setDrafts((prev) =>
      prev.map((d) => (d.key === key ? { ...d, ...patch } : d)),
    );
  }

  function issueFor(key: string, field: "name" | "km" | "cutoff") {
    const found = issues.filter((i) => i.key === key && i.field === field);
    const error = found.find((i) => !i.warning);
    if (error) return showErrors ? error : null;
    return found[0] ?? null;
  }

  const englishItems = useMemo(() => collectEnglishItems(drafts), [drafts]);

  async function fillEnglish() {
    setTranslating(true);
    try {
      const res = await suggestEnglishAction(
        englishItems,
        `${year}년 ${course.name} 코스의 보급소`,
      );
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      // 기다리는 동안 바뀐 입력을 기준으로 채운다(그사이 사람이 입력한 칸은 그대로)
      setDrafts((prev) => applyEnglish(prev, res.items).drafts);
      if (res.items.length > 0) {
        toast.success("영어 추천을 채웠습니다. 저장 전에 확인하세요.");
      } else {
        toast.error("번역 결과가 비어 있습니다.");
      }
    } catch (err) {
      console.error(err);
      toast.error("번역에 실패했습니다.");
    } finally {
      setTranslating(false);
    }
  }

  async function handleSave() {
    if (errors.length > 0) {
      setShowErrors(true);
      toast.error("입력을 확인하세요.");
      return;
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const { upserts, deleteIds } = planSave(course.id, drafts, existing);
      if (upserts.length > 0) {
        const { error } = await supabase
          .from("course_supply_stations")
          .upsert(upserts as never, { onConflict: "id" });
        if (error) throw error;
      }
      if (deleteIds.length > 0) {
        const { error } = await supabase
          .from("course_supply_stations")
          .delete()
          .in("id", deleteIds);
        if (error) throw error;
      }
      toast.success("보급소가 저장되었습니다.");
      await onSaved();
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <DialogHeader className="shrink-0">
        <DialogTitle>
          보급소 · {year}년 {course.name}
        </DialogTitle>
        <DialogDescription>
          주최 측 안내의 km를 그대로 입력합니다. 코스 거리 {course.distance}km.
          저장하면 km 순으로 정렬됩니다.
        </DialogDescription>
      </DialogHeader>

      <div className="shrink-0">
        <SupplyProfile
          gpx={gpx}
          year={year}
          markers={markers}
          selectedKey={selectedKey}
          onPick={pickKm}
          onSelect={setSelectedKey}
        />
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-1 pb-1">
        {drafts.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
            <p>등록된 보급소가 없습니다.</p>
            {previous ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDrafts(copyAsDrafts(previous.rows))}
              >
                {previous.year}년 보급소 {previous.rows.length}곳 불러오기
              </Button>
            ) : null}
          </div>
        ) : (
          drafts.map((d, i) => {
            const nameIssue = issueFor(d.key, "name");
            const kmIssue = issueFor(d.key, "km");
            const cutoffIssue = issueFor(d.key, "cutoff");
            return (
              <div
                key={d.key}
                className={`space-y-3 rounded-lg border p-3 ${
                  d.key === selectedKey ? "border-primary ring-1 ring-primary" : ""
                }`}
              >
                <div className="grid grid-cols-[28px_88px_1fr_96px_88px_36px] items-start gap-2">
                  <button
                    type="button"
                    className={`mt-7 flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold ${
                      d.key === selectedKey
                        ? "border-primary bg-primary text-primary-foreground"
                        : "hover:border-primary hover:text-primary"
                    }`}
                    onClick={() =>
                      setSelectedKey(d.key === selectedKey ? null : d.key)
                    }
                    aria-pressed={d.key === selectedKey}
                    aria-label={`${i + 1}번 보급소 위치를 프로필에서 지정`}
                    title="프로필에서 위치 지정"
                  >
                    {i + 1}
                  </button>
                  <Field label="km *" issue={kmIssue}>
                    <Input
                      type="number"
                      inputMode="decimal"
                      step={0.1}
                      min={0}
                      value={d.km}
                      onChange={(e) => update(d.key, { km: e.target.value })}
                      aria-label={`${i + 1}번 보급소 km`}
                    />
                  </Field>
                  <Field label="이름 *" issue={nameIssue}>
                    <Input
                      value={d.name}
                      autoFocus={d.key === focusKey}
                      placeholder="예: 구룡령 보급소"
                      className={PLACEHOLDER}
                      onChange={(e) => update(d.key, { name: e.target.value })}
                    />
                  </Field>
                  <Field label="종류">
                    <Select
                      value={d.kind}
                      onValueChange={(v) =>
                        update(d.key, { kind: v as SupplyKind })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(SUPPLY_KIND_LABELS) as SupplyKind[]).map(
                          (k) => (
                            <SelectItem key={k} value={k}>
                              {SUPPLY_KIND_LABELS[k]}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="컷오프" issue={cutoffIssue}>
                    <Input
                      value={d.cutoff}
                      placeholder="예: 11:30"
                      className={PLACEHOLDER}
                      inputMode="numeric"
                      onChange={(e) =>
                        update(d.key, { cutoff: e.target.value })
                      }
                    />
                  </Field>
                  {/* 처음 한 줄을 입력할 때는 취소로 충분하다. 두 줄 이상이거나 저장된 줄일 때만 삭제를 보인다 */}
                  {drafts.length > 1 || d.id ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="mt-6 text-destructive hover:text-destructive"
                      onClick={() => {
                        setDrafts((prev) => prev.filter((x) => x.key !== d.key));
                        if (d.key === selectedKey) setSelectedKey(null);
                      }}
                      aria-label={`${i + 1}번 보급소 삭제`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : (
                    <span />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="이름 (영어)">
                    <Input
                      lang="en"
                      value={d.name_en}
                      placeholder="예: Guryongnyeong aid station"
                      className={PLACEHOLDER}
                      onChange={(e) =>
                        update(d.key, { name_en: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="출처 링크">
                    <Input
                      type="url"
                      value={d.source_url}
                      placeholder="https://..."
                      className={PLACEHOLDER}
                      onChange={(e) =>
                        update(d.key, { source_url: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="메모">
                    <Input
                      value={d.note}
                      onChange={(e) => update(d.key, { note: e.target.value })}
                    />
                  </Field>
                  <Field label="메모 (영어)">
                    <Input
                      lang="en"
                      value={d.note_en}
                      onChange={(e) =>
                        update(d.key, { note_en: e.target.value })
                      }
                    />
                  </Field>
                </div>
              </div>
            );
          })
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setDrafts((prev) => [...prev, emptyDraft()])}
          >
            <Plus className="mr-1 h-4 w-4" />
            보급소 추가
          </Button>
          {/* 영어 칸이 빈 줄이 있을 때만: AI가 추천을 채우고, 저장 전에 사람이 확인한다 */}
          {englishItems.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fillEnglish}
              disabled={translating}
            >
              <Languages className="mr-1 h-4 w-4" />
              {translating
                ? "번역 중..."
                : `영어 칸 채우기 (${englishItems.length})`}
            </Button>
          ) : null}
        </div>
      </div>

      <DialogFooter className="shrink-0 border-t pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          취소
        </Button>
        <Button type="button" onClick={handleSave} disabled={saving}>
          {saving ? "저장 중..." : "저장"}
        </Button>
      </DialogFooter>
    </>
  );
}

/** 예시 글자가 입력한 값처럼 보이지 않게 흐리게 */
const PLACEHOLDER = "placeholder:text-muted-foreground/40";

function Field({
  label,
  issue,
  children,
}: {
  label: string;
  issue?: { message: string; warning?: boolean } | null;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
      {issue ? (
        <p
          className={
            issue.warning
              ? "text-xs text-amber-600"
              : "text-xs text-destructive"
          }
        >
          {issue.message}
        </p>
      ) : null}
    </div>
  );
}
