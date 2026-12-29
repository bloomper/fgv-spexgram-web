"use client";

import { useTranslations } from "next-intl";
import { useDialogs } from "@bloomper/fgv-web-ui/shell/dialogs";
import type { ActionResult } from "@/lib/graphql.server";

/**
 * Runs a move or a merge, and when the server refuses it because more people would see photos of an album for
 * participants, asks the editor in the server's words and runs it again confirmed. Null when the editor says no.
 */
export function useWiderAudience() {
  const t = useTranslations("WiderAudience");
  const dialogs = useDialogs();

  return async <T>(work: (widerAudience: boolean) => Promise<ActionResult<T>>): Promise<ActionResult<T> | null> => {
    const result = await work(false);

    if (result.ok || result.code !== "WIDER_AUDIENCE") {
      return result;
    }

    const confirmed = await dialogs.confirm({
      title: t("title"),
      description: `${result.message} ${t("question")}`,
      confirmLabel: t("confirm"),
      destructive: true,
    });

    return confirmed ? work(true) : null;
  };
}
