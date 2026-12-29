"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { Badge } from "@bloomper/fgv-web-ui/ui/badge";
import { Button } from "@bloomper/fgv-web-ui/ui/button";
import { Checkbox } from "@bloomper/fgv-web-ui/ui/checkbox";
import { DataEmpty } from "@bloomper/fgv-web-ui/shell/data-empty";
import { useDialogs } from "@bloomper/fgv-web-ui/shell/dialogs";
import { publishAlbumsAction } from "@/app/(app)/manage/actions.server";
import { formatPeriod, kindName, type KindName } from "@/utils/format";
import { track } from "@bloomper/fgv-web-ui/shell/track";

/** The visibilities an album is published with; members' first, as the default. */
const TARGETS = ["MEMBERS", "PUBLIC"] as const;

type Target = (typeof TARGETS)[number];

export type AlbumToPublish = {
  id: string;
  title: string;
  dateFrom?: string | null;
  dateTo?: string | null;
  kind: KindName;
  /** Unpublished items that are published with the album. */
  items: number;
  /** Unpublished items left to their own review: contributions waiting and items an open report hides. */
  held: number;
  /** Items already public, which visitors see too once the album is public. */
  public: number;
};

/**
 * Unpublished albums, e.g. after an import, with checkboxes to publish the selected ones, or all of them, for members
 * or the public, each with its unpublished items, after a confirmation. Contributions waiting for review and reported
 * items are left to their own review.
 */
export function BulkPublish({ albums }: { albums: AlbumToPublish[] }) {
  const t = useTranslations("BulkPublish");
  const v = useTranslations("Visibility");
  const locale = useLocale();
  const router = useRouter();
  const dialogs = useDialogs();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<Target>("MEMBERS");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Only what is still listed counts: a refresh leaves out what was published
  const chosen = albums.filter((album) => selected.has(album.id));
  const allSelected = albums.length > 0 && chosen.length === albums.length;

  if (albums.length === 0) {
    return (
      <DataEmpty
        title={t("none")}
        description={null}
      />
    );
  }

  const run = async (some: AlbumToPublish[], all: boolean) => {
    const items = some.reduce((sum, album) => sum + album.items, 0);
    const held = some.reduce((sum, album) => sum + album.held, 0);
    const publicItems = some.reduce((sum, album) => sum + album.public, 0);
    const description = [
      target === "PUBLIC"
        ? t("confirmPublic", { count: items + publicItems })
        : t("confirmMembers", { count: items }),
      target === "MEMBERS" && publicItems > 0 ? t("confirmStillPublic", { count: publicItems }) : null,
      held > 0 ? t("confirmHeld", { count: held }) : null,
      t("confirmUndo"),
    ]
      .filter(Boolean)
      .join(" ");
    const confirmed = await dialogs.confirm({
      title: all
        ? t("confirmAll", { count: some.length, visibility: target })
        : t("confirmSelected", { count: some.length, visibility: target }),
      description,
      confirmLabel: t("publish"),
      destructive: target === "PUBLIC",
    });

    if (!confirmed) {
      return;
    }
    start(async () => {
      const result = await publishAlbumsAction(all ? null : some.map((album) => album.id), target);

      if (result.ok) {
        track("albums-publish", { visibility: target, count: result.data.albums, items: result.data.items });
        toast.success(t("published", { albums: result.data.albums, items: result.data.items }));
        setSelected(new Set());
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });
  };

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap gap-x-6 gap-y-2"
        role="radiogroup"
        aria-label={t("visibility")}
      >
        {TARGETS.map((value) => (
          <label
            key={value}
            className="flex items-start gap-2 text-sm"
          >
            <input
              type="radio"
              name="publish-visibility"
              value={value}
              checked={target === value}
              onChange={() => setTarget(value)}
              className="accent-primary mt-1"
            />
            <span>
              <span className="font-medium">{v(value)}</span>
              <span className="text-muted-foreground block">{t(`describe.${value}`)}</span>
            </span>
          </label>
        ))}
      </div>
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-xl font-semibold">
            {t("albums")} <span className="text-muted-foreground text-sm tabular-nums">{albums.length}</span>
          </h2>
          <Button
            size="sm"
            variant="outline"
            disabled={pending || chosen.length === 0}
            onClick={() => run(chosen, false)}
          >
            <Send aria-hidden /> {t("publishSelected", { count: chosen.length })}
          </Button>
          <Button
            size="sm"
            disabled={pending}
            onClick={() => run(albums, true)}
          >
            <Send aria-hidden /> {t("publishAll", { count: albums.length })}
          </Button>
        </div>
        <ul className="divide-border border-border bg-card max-h-[36rem] divide-y overflow-y-auto rounded-lg border text-sm">
          <li className="flex items-center gap-3 px-3 py-2">
            <label className="text-muted-foreground flex items-center gap-2">
              <Checkbox
                checked={allSelected}
                indeterminate={!allSelected && chosen.length > 0}
                onCheckedChange={(checked) => setSelected(new Set(checked ? albums.map((album) => album.id) : []))}
              />
              {t("selectAll")}
            </label>
          </li>
          {albums.map((album) => (
            <li
              key={album.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"
            >
              <Checkbox
                aria-label={t("select", { label: album.title })}
                checked={selected.has(album.id)}
                onCheckedChange={(checked) =>
                  setSelected((current) => {
                    const next = new Set(current);

                    if (checked) {
                      next.add(album.id);
                    } else {
                      next.delete(album.id);
                    }
                    return next;
                  })
                }
              />
              <Link
                href={`/manage/albums/${album.id}`}
                className="hover:text-link font-medium"
              >
                {album.title}
              </Link>
              <span className="text-muted-foreground text-xs">
                {[kindName(album.kind, locale), formatPeriod(album.dateFrom, album.dateTo, locale)]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span className="text-muted-foreground text-xs tabular-nums">{t("items", { count: album.items })}</span>
              {album.held > 0 && <Badge variant="outline">{t("held", { count: album.held })}</Badge>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
