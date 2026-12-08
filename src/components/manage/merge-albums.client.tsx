"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Merge } from "lucide-react";
import { Badge } from "@bloomper/fgv-web-ui/ui/badge";
import { Button } from "@bloomper/fgv-web-ui/ui/button";
import { Checkbox } from "@bloomper/fgv-web-ui/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@bloomper/fgv-web-ui/ui/dialog";
import { Label } from "@bloomper/fgv-web-ui/ui/label";
import { mergeAlbumsAction } from "@/app/(app)/manage/actions.server";
import { formatPeriod } from "@/utils/format";

export type MergeCandidate = {
  id: string;
  title: string;
  dateFrom?: string | null;
  itemCount: number;
  visibility: string;
};

/**
 * Merges other albums about the same spex into this one: their photos and videos move here (the files stay where they
 * are), the album takes the dates and place it lacks, and the other albums go to the trash, where they can be restored.
 */
export function MergeAlbums({ albumId, candidates }: { albumId: string; candidates: MergeCandidate[] }) {
  const t = useTranslations("ManageAlbum.merge");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const total = candidates.filter((candidate) => selected.has(candidate.id)).reduce((sum, candidate) => sum + candidate.itemCount, 0);

  const toggle = (id: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);

      if (on) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });

  const submit = () =>
    start(async () => {
      const result = await mergeAlbumsAction(albumId, [...selected]);

      if (!result.ok) {
        toast.error(result.message);
      } else if (result.data) {
        toast.success(t("done", { moved: result.data.moved, trashed: result.data.trashed }));
        setOpen(false);
        setSelected(new Set());
        router.refresh();
      }
    });

  return (
    <>
      <Button
        variant="outline"
        disabled={candidates.length === 0}
        onClick={() => setOpen(true)}
      >
        <Merge /> {t("button")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">{t("text")}</p>
          <ul className="max-h-80 space-y-1 overflow-y-auto rounded border p-2">
            {candidates.map((candidate) => (
              <li
                key={candidate.id}
                className="flex items-center gap-2 text-sm"
              >
                <Checkbox
                  id={`merge-${candidate.id}`}
                  checked={selected.has(candidate.id)}
                  onCheckedChange={(checked) => toggle(candidate.id, checked === true)}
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
          {selected.size > 0 && <p className="text-sm">{t("summary", { albums: selected.size, items: total })}</p>}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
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
