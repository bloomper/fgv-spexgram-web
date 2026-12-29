"use client";

import * as React from "react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@bloomper/fgv-web-ui/ui/button";
import { Label } from "@bloomper/fgv-web-ui/ui/label";
import { Textarea } from "@bloomper/fgv-web-ui/ui/textarea";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@bloomper/fgv-web-ui/ui/alert-dialog";

type Question = { title: string; description: string };
type Rejection = { message: string | null };

/**
 * Asks before a member's contributions or suggestion are rejected, with an optional message to the member in the same
 * dialog: null when cancelled, else the message, null when none was written. (`useDialogs().prompt` answers null for
 * both.) Render the returned dialog with the component.
 */
export function useRejection(): [(question: Question) => Promise<Rejection | null>, React.ReactNode] {
  const t = useTranslations("Review");
  const common = useTranslations("Common");
  const [asked, setAsked] = useState<(Question & { resolve: (answer: Rejection | null) => void }) | null>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");

  const ask = (question: Question) =>
    new Promise<Rejection | null>((resolve) => {
      setMessage("");
      setAsked({ ...question, resolve });
      setOpen(true);
    });

  const answer = (rejection: Rejection | null) => {
    setOpen(false);
    asked?.resolve(rejection);
  };

  const dialog = (
    <AlertDialog
      open={open}
      onOpenChange={(next) => !next && answer(null)}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{asked?.title}</AlertDialogTitle>
          <AlertDialogDescription>{asked?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="rejection-message">{t("message")}</Label>
          <Textarea
            id="rejection-message"
            value={message}
            maxLength={2000}
            rows={3}
            onChange={(event) => setMessage(event.target.value)}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>{common("cancel")}</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => answer({ message: message.trim() || null })}
          >
            {t("reject")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return [ask, dialog];
}
