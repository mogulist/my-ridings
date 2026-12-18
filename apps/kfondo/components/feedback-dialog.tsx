"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

/** 피드백 보내기. 푸터와 메뉴가 같이 쓴다 */
export function FeedbackDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("sending");

    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, message }),
    });

    setStatus(res.ok ? "done" : "error");
  };

  const handleOpenChange = (value: boolean) => {
    onOpenChange(value);
    if (!value) {
      setName("");
      setEmail("");
      setMessage("");
      setStatus("idle");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("feedback.title")}</DialogTitle>
        </DialogHeader>
        {status === "done" ? (
          <div className="py-8 text-center space-y-2">
            <p className="text-2xl">🙏</p>
            <p className="font-medium">{t("feedback.thanks")}</p>
            <p className="text-sm text-muted-foreground">{t("feedback.received")}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="feedback-name">{t("feedback.name")}</Label>
              <Input
                id="feedback-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("feedback.namePlaceholder")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="feedback-email">{t("feedback.email")}</Label>
              <Input
                id="feedback-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@email.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="feedback-message">{t("feedback.message")}</Label>
              <Textarea
                id="feedback-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t("feedback.placeholder")}
                rows={4}
                required
              />
            </div>
            {status === "error" && <p className="text-sm text-destructive">{t("feedback.error")}</p>}
            <Button type="submit" className="w-full" disabled={status === "sending"}>
              {status === "sending" ? t("feedback.sending") : t("feedback.send")}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
