"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/database.types";
import type { EventEditionWithCourses } from "./types";

type CourseInsert = Database["public"]["Tables"]["courses"]["Insert"];

const schema = z.object({
  edition_id: z.string().uuid("에디션을 선택하세요"),
  course_type: z.string().trim().min(1, "코스 타입을 입력하세요"),
  name: z.string().trim().min(1, "코스명을 입력하세요"),
  distance: z.coerce.number().min(0),
});

type Values = z.infer<typeof schema>;

/**
 * 새 코스: 꼭 필요한 칸만 받아 만들고, 나머지(GPX, 지점·구간 등)는 코스 상세 페이지에서 채운다.
 */
export function NewCourseDialog({
  open,
  onOpenChange,
  eventId,
  editions,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  editions: EventEditionWithCourses[];
  onCreated: () => Promise<void> | void;
}) {
  const router = useRouter();
  const sorted = useMemo(() => [...editions].sort((a, b) => b.year - a.year), [editions]);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { edition_id: "", course_type: "", name: "", distance: 0 },
  });

  useEffect(() => {
    if (open) form.reset({ edition_id: sorted[0]?.id ?? "", course_type: "", name: "", distance: 0 });
  }, [open, sorted, form]);

  async function onSubmit(values: Values) {
    const edition = editions.find((ed) => ed.id === values.edition_id);
    const duplicate = edition?.courses.some(
      (c) => c.course_type.trim() === values.course_type && c.name.trim() === values.name,
    );
    if (duplicate) {
      toast.error("이 에디션에 동일한 코스 타입과 코스명이 이미 있습니다.");
      return;
    }
    const payload: CourseInsert = {
      edition_id: values.edition_id,
      course_type: values.course_type,
      name: values.name,
      distance: values.distance,
      elevation: 0,
      registered_count: 0,
    };
    const supabase = createClient();
    const { data, error } = await supabase
      .from("courses")
      .insert(payload as never)
      .select("id")
      .single();
    if (error || !data) {
      console.error(error);
      toast.error("코스를 만들지 못했습니다.");
      return;
    }
    toast.success("코스를 만들었습니다. 나머지 정보를 채우세요.");
    await onCreated();
    onOpenChange(false);
    router.push(`/admin/events/${eventId}/courses/${(data as { id: string }).id}`);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>새 코스 추가</DialogTitle>
          <DialogDescription>
            만든 뒤 코스 페이지에서 GPX, 획득고도, 지점·구간을 채웁니다.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="edition_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>에디션 *</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="에디션 선택" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {sorted.map((ed) => (
                        <SelectItem key={ed.id} value={ed.id}>
                          {ed.year}년
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="course_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>코스 타입 *</FormLabel>
                    <FormControl>
                      <Input placeholder="예: granfondo" className="placeholder:text-muted-foreground/50" {...field} />
                    </FormControl>
                    <FormDescription>주소에 쓰입니다</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>코스명 *</FormLabel>
                    <FormControl>
                      <Input placeholder="예: 그란폰도" className="placeholder:text-muted-foreground/50" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="distance"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>거리 (km)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step={0.1}
                      min={0}
                      {...field}
                      onChange={(e) => field.onChange(e.target.valueAsNumber || 0)}
                    />
                  </FormControl>
                  <FormDescription>GPX를 올린 뒤 코스 페이지에서 GPX 기준으로 채울 수도 있습니다</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                취소
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                만들고 열기
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
