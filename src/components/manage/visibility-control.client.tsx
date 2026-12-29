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
 * same (members, for an album for participants). Only an album about a spex can be for participants. The change is
 * confirmed with who will see it: how many photos and videos visitors will, also those marked public in an album for
 * members, and that others than the participants will when it was only for them (also while unpublished,
 * `participantsOnly`).
 */
export function VisibilityControl({
  albumId,
  visibility,
  participantsOnly = false,
  counts,
  hasSpex,
}: {
  albumId: string;
  visibility: Visibility;
  participantsOnly?: boolean;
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

  const forParticipants = visibility === "PARTICIPANTS" || participantsOnly;
  // Marked public, an item is shown to visitors also in an album for members; not when it leaves participants for members
  const stillPublic = items || forParticipants ? 0 : publicAfter(counts, false);

  const apply = async () => {
    const wider = forParticipants && (chosen === "MEMBERS" || chosen === "PUBLIC");
    const description =
      chosen === "PUBLIC"
        ? t("confirmPublic", { count: publicAfter(counts, items) })
        : chosen === "MEMBERS"
          ? `${t("confirmMembers")}${stillPublic > 0 ? ` ${t("confirmStillPublic", { count: stillPublic })}` : ""}`
          : chosen === "PARTICIPANTS"
            ? t("confirmParticipants")
            : `${t("confirmUnpublished")}${forParticipants ? ` ${t("confirmStaysForParticipants")}` : ""}`;
    const sentences = [
      wider ? t("confirmWider") : null,
      description,
      items ? t("confirmItems", { count: total }) : null,
    ].filter(Boolean);
    const confirmed = await dialogs.confirm({
      title: t("confirmTitle", { visibility: v(chosen) }),
      description: sentences.join(" "),
      confirmLabel: t("apply"),
      destructive: chosen === "PUBLIC" || wider,
    });

    if (!confirmed) {
      return;
    }
    start(async () => {
      const result = await setAlbumVisibilityAction(albumId, chosen, items, wider);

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
      {participantsOnly && <p className="text-sm">{t("participantsOnly")}</p>}
      <Button
        onClick={apply}
        disabled={pending || unchanged}
      >
        {t("apply")}
      </Button>
    </fieldset>
  );
}
