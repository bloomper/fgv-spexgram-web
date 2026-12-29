"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Merge } from "lucide-react";
import { Badge } from "@bloomper/fgv-web-ui/ui/badge";
import { Button } from "@bloomper/fgv-web-ui/ui/button";
import { Checkbox } from "@bloomper/fgv-web-ui/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@bloomper/fgv-web-ui/ui/dialog";
import { Input } from "@bloomper/fgv-web-ui/ui/input";
import { Label } from "@bloomper/fgv-web-ui/ui/label";
import { mergeAlbumsAction, searchMergeCandidatesAction } from "@/app/(app)/manage/actions.server";
import { useWiderAudience } from "@/components/manage/use-wider-audience.client";
import { mergeRows } from "@/lib/gram/merge-candidates";
import { formatPeriod } from "@/utils/format";

export type MergeCandidate = {
  id: string;
  title: string;
  dateFrom?: string | null;
  itemCount: number;
  visibility: string;
};

/**
 * Merges other albums into this one: those about the same spex are suggested, and any other can be searched for. Their
 * photos and videos move here (the files stay where they are), the album takes the dates, place and spex it lacks (no
 * spex when it is for participants), and the other albums go to the trash, where they can be restored. `compact` is the short button of the page header.
 */
export function MergeAlbums({
  albumId,
  candidates,
  compact = false,
}: {
  albumId: string;
  candidates: MergeCandidate[];
  compact?: boolean;
}) {
  const t = useTranslations("ManageAlbum.merge");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const router = useRouter();
  const confirmWider = useWiderAudience();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<MergeCandidate[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MergeCandidate[] | null>(null);
  const [pending, start] = useTransition();
  const [searching, startSearch] = useTransition();
  const latest = useRef("");
  const searched = query.trim().length >= 2;
  const suggested = new Set(candidates.map((candidate) => candidate.id));
  const rows = mergeRows(chosen, searched ? (results ?? []) : candidates, suggested);
  const selected = new Set(chosen.map((album) => album.id));
  const total = chosen.reduce((sum, album) => sum + album.itemCount, 0);

  useEffect(() => {
    const q = query.trim();

    latest.current = q;
    if (!open || q.length < 2) {
      return;
    }

    const timer = setTimeout(
      () =>
        startSearch(async () => {
          const result = await searchMergeCandidatesAction(albumId, q);

          if (latest.current !== q) {
            return;
          }
          if (result.ok) {
            setResults(result.data);
          } else {
            toast.error(result.message);
          }
        }),
      300
    );

    return () => clearTimeout(timer);
  }, [albumId, open, query]);

  const toggle = (album: MergeCandidate, on: boolean) =>
    setChosen((current) => {
      const others = current.filter((other) => other.id !== album.id);

      return on ? [...others, album] : others;
    });

  const close = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setChosen([]);
      setQuery("");
      setResults(null);
    }
  };

  const submit = () =>
    start(async () => {
      const result = await confirmWider((widerAudience) => mergeAlbumsAction(albumId, [...selected], widerAudience));

      if (result === null) {
        return;
      }
      if (!result.ok) {
        toast.error(result.message);
      } else if (result.data) {
        toast.success(t("done", { moved: result.data.moved, trashed: result.data.trashed }));
        close(false);
        router.refresh();
      }
    });

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
      >
        <Merge /> {compact ? t("headerButton") : t("button")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={close}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">{t("text")}</p>
          <div className="space-y-2">
            <Label htmlFor={`merge-search-${compact ? "header" : "section"}`}>{t("searchLabel")}</Label>
            <Input
              id={`merge-search-${compact ? "header" : "section"}`}
              type="search"
              value={query}
              placeholder={t("searchPlaceholder")}
              maxLength={100}
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <p
            className="text-muted-foreground text-sm"
            aria-live="polite"
          >
            {searched
              ? searching
                ? t("searching")
                : results && results.length === 0
                  ? t("noResults")
                  : t("results")
              : candidates.length > 0
                ? t("suggestedList")
                : t("noSuggestions")}
          </p>
          {rows.length > 0 && (
            <ul className="max-h-80 space-y-1 overflow-y-auto rounded border p-2">
              {rows.map((candidate) => (
                <li
                  key={candidate.id}
                  className="flex items-center gap-2 text-sm"
                >
                  <Checkbox
                    id={`merge-${candidate.id}`}
                    checked={selected.has(candidate.id)}
                    onCheckedChange={(checked) => toggle(candidate, checked === true)}
                  />
                  <Label
                    htmlFor={`merge-${candidate.id}`}
                    className="flex-1 font-normal"
                  >
                    {candidate.title}
                    <span className="text-muted-foreground">
                      {" "}
                      · {[formatPeriod(candidate.dateFrom, null, locale), t("items", { count: candidate.itemCount })].filter(Boolean).join(" · ")}
                    </span>
                  </Label>
                  {candidate.visibility === "UNPUBLISHED" && <Badge variant="secondary">{t("unpublished")}</Badge>}
                </li>
              ))}
            </ul>
          )}
          {selected.size > 0 && <p className="text-sm">{t("summary", { albums: selected.size, items: total })}</p>}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => close(false)}
            >
              {tCommon("cancel")}
            </Button>
            <Button
              disabled={selected.size === 0 || pending}
              onClick={submit}
            >
              {t("confirm", { count: selected.size })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
