"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@bloomper/fgv-web-ui/ui/button";
import { Checkbox } from "@bloomper/fgv-web-ui/ui/checkbox";
import { useDialogs } from "@bloomper/fgv-web-ui/shell/dialogs";
import { setAlbumVisibilityAction } from "@/app/(app)/manage/actions.server";
import type { Visibility } from "@/gql/graphql";
import { useServerState } from "@bloomper/fgv-web-ui/hooks/use-server-state";
import { ALBUM_VISIBILITIES, publicAfter } from "@/utils/gram";
import { track } from "@bloomper/fgv-web-ui/shell/track";

/**
 * Who sees the album: unpublished, those active in its spex, members or public, optionally setting every item to the
 * same (members, for an album for participants). Only an album about a spex can be for participants. Making it public
 * is confirmed with how many photos and videos visitors will see.
 */
export function VisibilityControl({
  albumId,
  visibility,
  counts,
  hasSpex,
}: {
  albumId: string;
  visibility: Visibility;
  counts: { visibility: Visibility; count: number }[];
  hasSpex: boolean;
}) {
  const t = useTranslations("VisibilityControl");
  const v = useTranslations("Visibility");
  const router = useRouter();
  const dialogs = useDialogs();
  const [chosen, setChosen] = useServerState(visibility);
  const [items, setItems] = useState(false);
  const [pending, start] = useTransition();
  const total = counts.reduce((sum, count) => sum + count.count, 0);
  const unchanged = chosen === visibility && !items;

  const apply = async () => {
    const description =
      chosen === "PUBLIC"
        ? t("confirmPublic", { count: publicAfter(counts, items) })
        : chosen === "MEMBERS"
          ? t("confirmMembers")
          : chosen === "PARTICIPANTS"
            ? t("confirmParticipants")
            : t("confirmUnpublished");
    const confirmed = await dialogs.confirm({
      title: t("confirmTitle", { visibility: v(chosen) }),
      description: items ? `${description} ${t("confirmItems", { count: total })}` : description,
      confirmLabel: t("apply"),
      destructive: chosen === "PUBLIC",
    });

    if (!confirmed) {
      return;
    }
    start(async () => {
      const result = await setAlbumVisibilityAction(albumId, chosen, items);

      if (result.ok) {
        track("album-visibility", { visibility: chosen, items });
        toast.success(t("saved"));
        if (result.data > 0) {
          toast.warning(t("skipped", { count: result.data }));
        }
        setItems(false);
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });
  };

  return (
    <fieldset className="space-y-3 rounded-lg border p-4">
      <legend className="px-1 text-lg font-semibold">{t("title")}</legend>
      <div
        className="space-y-2"
        role="radiogroup"
        aria-label={t("title")}
      >
        {ALBUM_VISIBILITIES.map((value) => {
          // An album is for participants only when it is about a spex; one that already is stays selectable
          const disabled = value === "PARTICIPANTS" && !hasSpex && visibility !== "PARTICIPANTS";

          return (
            <label
              key={value}
              className="flex items-start gap-2 text-sm has-disabled:opacity-60"
            >
              <input
                type="radio"
                name="album-visibility"
                value={value}
                checked={chosen === value}
                disabled={disabled}
                onChange={() => setChosen(value)}
                className="accent-primary mt-1"
              />
              <span>
                <span className="font-medium">{v(value)}</span>
                <span className="text-muted-foreground block">
                  {t(`describe.${value}`)}
                  {disabled && ` ${t("participantsNeedSpex")}`}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          className="relative after:absolute after:-inset-2"
          checked={items}
          onCheckedChange={(checked) => setItems(checked)}
        />
        {t("items", { count: total })}
      </label>
      <p className="text-muted-foreground text-xs">
        {t("counts", {
          unpublished: counts.find((count) => count.visibility === "UNPUBLISHED")?.count ?? 0,
          members: counts.find((count) => count.visibility === "MEMBERS")?.count ?? 0,
          public: counts.find((count) => count.visibility === "PUBLIC")?.count ?? 0,
        })}
      </p>
      <Button
        onClick={apply}
        disabled={pending || unchanged}
      >
        {t("apply")}
      </Button>
    </fieldset>
  );
}
