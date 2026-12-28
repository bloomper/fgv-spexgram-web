"use client";

import * as React from "react";
import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { FlipHorizontal2, LoaderCircle, RotateCcw, RotateCw, Undo2 } from "lucide-react";
import { Button } from "@bloomper/fgv-web-ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bloomper/fgv-web-ui/ui/dialog";
import { editPhotoAction, photoEditAction } from "@/app/(app)/manage/actions.server";
import {
  type Crop,
  type Edit,
  aspectCrop,
  FULL,
  isWhole,
  mirrorEdit,
  NO_EDIT,
  resizeCrop,
  rotateEdit,
} from "@/utils/photo-edit";
import { track } from "@bloomper/fgv-web-ui/shell/track";

type Source = { url: string; width: number; height: number };

const ASPECTS = [
  { key: "free", ratio: null },
  { key: "square", ratio: 1 },
  { key: "fourThree", ratio: 4 / 3 },
  { key: "threeTwo", ratio: 3 / 2 },
  { key: "sixteenNine", ratio: 16 / 9 },
] as const;

type Aspect = (typeof ASPECTS)[number]["key"];

/** The handles: which edges each one moves, -1 the left or top, 1 the right or bottom. */
const HANDLES = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const;

const STEP = 0.01;

/**
 * Turns, mirrors and crops a photo, as editors see it: Immich keeps the edits and the original file as uploaded, and
 * makes the edited thumbnails in a while; the old ones are shown until then. Opens with the photo's earlier edits.
 */
export function PhotoEditor({
  itemId,
  albumId,
  onClose,
  onSaved,
}: {
  itemId: string;
  albumId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("PhotoEditor");
  const [source, setSource] = useState<Source | null>(null);
  const [failed, setFailed] = useState(false);
  const [edit, setEdit] = useState<Edit>(NO_EDIT);
  const [aspect, setAspect] = useState<Aspect>("free");
  const [pending, start] = useTransition();

  useEffect(() => {
    let current = true;

    photoEditAction(itemId).then((result) => {
      if (!current) {
        return;
      }
      if (result.ok && result.data) {
        const { rotation, mirrored, crop, sourceUrl, sourceWidth, sourceHeight } = result.data;

        setSource({ url: sourceUrl, width: sourceWidth, height: sourceHeight });
        setEdit({ rotation, mirrored, crop: crop ?? FULL });
      } else {
        setFailed(true);
        if (!result.ok) {
          toast.error(result.message);
        }
      }
    });
    return () => {
      current = false;
    };
  }, [itemId]);

  const quarter = edit.rotation === 90 || edit.rotation === 270;
  // The size of the photo as the editor sees it, turned
  const shown = source && {
    width: quarter ? source.height : source.width,
    height: quarter ? source.width : source.height,
  };
  const ratioOf = (key: Aspect) => {
    const ratio = ASPECTS.find((option) => option.key === key)?.ratio ?? null;

    // Landscape ratios for a landscape photo, portrait ones for a portrait photo
    return ratio === null || !shown ? null : shown.width >= shown.height ? ratio : 1 / ratio;
  };
  const ratio = ratioOf(aspect);
  const changed = edit.rotation !== 0 || edit.mirrored || !isWhole(edit.crop);

  const save = () =>
    start(async () => {
      const result = await editPhotoAction(itemId, albumId, {
        rotation: edit.rotation,
        mirrored: edit.mirrored,
        crop: isWhole(edit.crop) ? null : edit.crop,
      });

      if (result.ok) {
        track("item-edit", { rotated: edit.rotation !== 0, mirrored: edit.mirrored, cropped: !isWhole(edit.crop) });
        toast.success(t("saved"));
        onSaved();
      } else {
        toast.error(result.message);
      }
    });

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!source}
            onClick={() => setEdit((current) => rotateEdit(current, 270))}
          >
            <RotateCcw /> {t("rotateLeft")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!source}
            onClick={() => setEdit((current) => rotateEdit(current, 90))}
          >
            <RotateCw /> {t("rotateRight")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!source}
            aria-pressed={edit.mirrored}
            onClick={() => setEdit((current) => mirrorEdit(current))}
          >
            <FlipHorizontal2 /> {t("mirror")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!source || !changed}
            onClick={() => {
              setEdit(NO_EDIT);
              setAspect("free");
            }}
          >
            <Undo2 /> {t("reset")}
          </Button>
        </div>
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={t("aspect")}
        >
          <span className="text-muted-foreground mr-1 text-sm">{t("aspect")}</span>
          {ASPECTS.map((option) => (
            <Button
              key={option.key}
              type="button"
              size="sm"
              variant={aspect === option.key ? "secondary" : "ghost"}
              aria-pressed={aspect === option.key}
              disabled={!source}
              onClick={() => {
                setAspect(option.key);

                const next = ratioOf(option.key);

                if (next !== null && shown) {
                  setEdit((current) => ({ ...current, crop: aspectCrop(next, shown) }));
                }
              }}
            >
              {t(`aspects.${option.key}`)}
            </Button>
          ))}
        </div>
        <div className="bg-muted/40 flex min-h-48 items-center justify-center rounded-md p-4">
          {source && shown ? (
            <Stage
              source={source}
              shown={shown}
              edit={edit}
              ratio={ratio}
              label={t("cropArea")}
              onCrop={(crop) => setEdit((current) => ({ ...current, crop }))}
            />
          ) : failed ? (
            <p className="text-muted-foreground text-sm">{t("unavailable")}</p>
          ) : (
            <LoaderCircle
              className="text-muted-foreground size-6 animate-spin"
              aria-label={t("loading")}
            />
          )}
        </div>
        <p className="text-muted-foreground text-xs">{t("originalKept")}</p>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
          >
            {t("cancel")}
          </Button>
          <Button
            type="button"
            disabled={!source || pending}
            onClick={save}
          >
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The photo turned and mirrored as it will be, with the part kept framed: drag inside the frame to move it, its handles
 * to resize it, or use the arrow keys (with Shift to resize).
 */
function Stage({
  source,
  shown,
  edit,
  ratio,
  label,
  onCrop,
}: {
  source: Source;
  shown: { width: number; height: number };
  edit: Edit;
  ratio: number | null;
  label: string;
  onCrop: (crop: Crop) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: readonly [number, number] | null; from: { x: number; y: number }; crop: Crop } | null>(
    null
  );
  const quarter = edit.rotation === 90 || edit.rotation === 270;
  const { crop } = edit;

  const point = (event: React.PointerEvent) => {
    const box = stage.current!.getBoundingClientRect();

    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  };

  const begin = (event: React.PointerEvent, handle: readonly [number, number] | null) => {
    event.preventDefault();
    event.stopPropagation();
    stage.current?.setPointerCapture(event.pointerId);
    drag.current = { handle, from: point(event), crop };
  };

  const move = (event: React.PointerEvent) => {
    const current = drag.current;

    if (!current) {
      return;
    }

    const at = point(event);

    onCrop(resizeCrop(current.crop, current.handle, at.x - current.from.x, at.y - current.from.y, ratio, shown));
  };

  const end = () => {
    drag.current = null;
  };

  const key = (event: React.KeyboardEvent) => {
    const dx = event.key === "ArrowLeft" ? -STEP : event.key === "ArrowRight" ? STEP : 0;
    const dy = event.key === "ArrowUp" ? -STEP : event.key === "ArrowDown" ? STEP : 0;

    if (dx === 0 && dy === 0) {
      return;
    }
    event.preventDefault();
    // Shift resizes from the bottom right corner, otherwise the frame moves
    onCrop(resizeCrop(crop, event.shiftKey ? [1, 1] : null, dx, dy, ratio, shown));
  };

  // The photo, as large as the dialog leaves room for
  const budget = "min(60vh, 100dvh - 26rem)";
  const frame = {
    left: `${crop.x * 100}%`,
    top: `${crop.y * 100}%`,
    width: `${crop.width * 100}%`,
    height: `${crop.height * 100}%`,
  };

  return (
    <div
      ref={stage}
      className="relative w-full touch-none select-none"
      style={{
        aspectRatio: `${shown.width} / ${shown.height}`,
        maxHeight: budget,
        maxWidth: `calc(${budget} * ${shown.width / shown.height})`,
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="absolute inset-0 overflow-hidden">
        {/* The unedited preview, turned and then mirrored as Immich will; never next/image */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={source.url}
          alt=""
          draggable={false}
          className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
          style={{
            width: quarter ? `${(shown.height / shown.width) * 100}%` : "100%",
            height: quarter ? `${(shown.width / shown.height) * 100}%` : "100%",
            transform: `translate(-50%, -50%) scaleX(${edit.mirrored ? -1 : 1}) rotate(${edit.rotation}deg)`,
          }}
        />
        {/* What is cut away, dimmed */}
        <div
          className="pointer-events-none absolute shadow-[0_0_0_9999px_rgb(0_0_0/0.6)]"
          style={frame}
        />
      </div>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${label} (${Math.round(crop.width * 100)} × ${Math.round(crop.height * 100)} %)`}
        className="focus-visible:ring-ring absolute cursor-move border-2 border-white outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        style={frame}
        onPointerDown={(event) => begin(event, null)}
        onKeyDown={key}
      >
        {/* Thirds, to place what matters */}
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
          {Array.from({ length: 9 }, (_, i) => (
            <div
              key={i}
              className="border-white/40 [&:not(:nth-child(3n))]:border-r [&:nth-child(-n+6)]:border-b"
            />
          ))}
        </div>
        {HANDLES.filter(([dx, dy]) => ratio === null || (dx !== 0 && dy !== 0)).map((handle) => {
          const corner = handle[0] !== 0 && handle[1] !== 0;

          return (
            <div
              key={handle.join()}
              aria-hidden
              data-handle={handle.join()}
              // A large area to grab, a small mark to see
              className={`absolute flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center after:block after:rounded-sm after:border after:border-black/40 after:bg-white after:shadow ${
                corner ? "after:size-3.5" : handle[0] === 0 ? "after:h-1.5 after:w-5" : "after:h-5 after:w-1.5"
              }`}
              style={{
                left: `${(handle[0] + 1) * 50}%`,
                top: `${(handle[1] + 1) * 50}%`,
                cursor: `${handle[1] < 0 ? "n" : handle[1] > 0 ? "s" : ""}${handle[0] < 0 ? "w" : handle[0] > 0 ? "e" : ""}-resize`,
              }}
              onPointerDown={(event) => begin(event, handle)}
            />
          );
        })}
      </div>
    </div>
  );
}
