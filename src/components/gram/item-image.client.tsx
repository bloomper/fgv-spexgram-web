"use client";

import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ImageOff, Loader2, Play, TriangleAlert } from "lucide-react";
import type { ItemStatus, ItemType } from "@/gql/graphql";
import { cn } from "@bloomper/fgv-web-ui/utils";
import { thumbhashUrl } from "@/utils/timeline";

type Props = {
  src: string | null | undefined;
  alt: string;
  status?: ItemStatus;
  type?: ItemType;
  className?: string;
  /** For the justified grid: fills its box. */
  fill?: boolean;
  loading?: "lazy" | "eager";
  sizes?: string;
  srcSet?: string;
  /**
   * Immich's thumbhash: a blurred placeholder until the image has loaded. Immich has made the thumbnail once there is
   * one, so an item still processing (e.g. a video waiting to be transcoded) shows it, marked as processing.
   */
  thumbhash?: string | null;
};

/**
 * A thumbnail or preview from the media server. While Immich processes the item, when it failed, and when the image
 * cannot be loaded (e.g. Immich is down), a placeholder says so instead; an item processing whose thumbnail Immich has
 * made (it has a thumbhash) shows the thumbnail with a mark. Videos get a play mark.
 */
export function ItemImage({
  src,
  alt,
  status = "READY",
  type = "PHOTO",
  className,
  fill,
  loading = "lazy",
  sizes,
  srcSet,
  thumbhash,
}: Props) {
  const t = useTranslations("Item");
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const placeholder = thumbhashUrl(thumbhash);
  const loaded = loadedSrc === src;
  const image = useRef<HTMLImageElement>(null);

  // An image may have loaded, or failed, before React listened for it: a failed one would otherwise stay hidden behind
  // its blurred placeholder instead of saying it cannot be shown
  useEffect(() => {
    if (image.current?.complete && src) {
      if (image.current.naturalWidth > 0) {
        setLoadedSrc(src);
      } else {
        setFailedSrc(src);
      }
    }
  }, [src]);
  const broken = !src || failedSrc === src;
  const processingWithThumbnail = status === "PROCESSING" && Boolean(thumbhash);

  if ((status !== "READY" && !processingWithThumbnail) || broken) {
    const Icon = status === "PROCESSING" ? Loader2 : status === "FAILED" ? TriangleAlert : ImageOff;
    const text = status === "PROCESSING" ? t("processing") : status === "FAILED" ? t("failed") : t("unavailable");

    return (
      <div
        role="img"
        aria-label={`${alt} (${text})`}
        className={cn(
          "bg-muted text-muted-foreground flex flex-col items-center justify-center gap-1 overflow-hidden p-2 text-center text-xs",
          fill && "h-full w-full",
          className
        )}
        data-status={status}
      >
        <Icon
          className={cn("size-6", status === "PROCESSING" && "animate-spin")}
          aria-hidden
        />
        <span className="max-w-full truncate">{text}</span>
      </div>
    );
  }

  return (
    <span
      className={cn("bg-muted relative block overflow-hidden bg-cover bg-center", fill && "h-full w-full", className)}
      style={placeholder ? { backgroundImage: `url(${placeholder})` } : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- signed addresses on the media server, never next/image */}
      <img
        ref={image}
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt}
        loading={loading}
        decoding="async"
        className={cn(
          "block h-full w-full object-cover",
          placeholder && "transition-opacity duration-300",
          placeholder && !loaded && "opacity-0"
        )}
        onLoad={() => setLoadedSrc(src)}
        onError={() => setFailedSrc(src)}
      />
      {type === "VIDEO" && !processingWithThumbnail && (
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          aria-hidden
        >
          <span className="rounded-full bg-black/55 p-2 text-white">
            <Play className="size-5 fill-current" />
          </span>
        </span>
      )}
      {processingWithThumbnail && (
        <span
          className="pointer-events-none absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded bg-black/65 px-1.5 py-0.5 text-[11px] text-white"
          data-status="PROCESSING"
        >
          <Loader2
            className="size-3 shrink-0 animate-spin"
            aria-hidden
          />
          <span className="truncate">{type === "VIDEO" ? t("transcoding") : t("processing")}</span>
        </span>
      )}
    </span>
  );
}
