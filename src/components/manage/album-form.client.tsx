"use client";

import * as React from "react";
import { useTransition } from "react";
import { useServerState } from "@bloomper/fgv-web-ui/hooks/use-server-state";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@bloomper/fgv-web-ui/ui/button";
import { Input } from "@bloomper/fgv-web-ui/ui/input";
import { DatePicker } from "@bloomper/fgv-web-ui/shell/date-picker";
import { Label } from "@bloomper/fgv-web-ui/ui/label";
import { Textarea } from "@bloomper/fgv-web-ui/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@bloomper/fgv-web-ui/ui/native-select";
import { type PickedSpex, SpexPicker } from "@/components/spex/spex-picker.client";
import { createAlbumAction, updateAlbumAction } from "@/app/(app)/manage/actions.server";
import { kindName } from "@/utils/format";
import { track } from "@bloomper/fgv-web-ui/shell/track";

export type AlbumFormValue = {
  id?: string;
  title: string;
  kindId: string | null;
  spex: PickedSpex[];
  dateFrom: string | null;
  dateTo: string | null;
  place: string | null;
  description: string | null;
};
import { useWiderAudience } from "@/components/manage/use-wider-audience.client";

type Kind = { id: string; nameSv: string; nameEn: string; isDefault: boolean };

/**
 * Creates or edits an album: its spex (or none), kind, title (by default the main spex's title and year and the kind),
 * dates, place and description.
 */
export function AlbumForm({
  album,
  kinds,
  spexipediaUrl,
}: {
  album?: AlbumFormValue;
  kinds: Kind[];
  /** Spexipedia's web, for editing the picked spex there. */
  spexipediaUrl?: string | null;
}) {
  const t = useTranslations("ManageAlbum");
  const locale = useLocale();
  const router = useRouter();
  const confirmWider = useWiderAudience();
  const [spex, setSpex] = useServerState<PickedSpex[]>(album?.spex ?? [], (list) => list.map((item) => item.id).join());
  const [none, setNone] = useServerState(album ? album.spex.length === 0 : false);
  const [pending, start] = useTransition();
  const defaultKind = kinds.find((kind) => kind.isDefault)?.id ?? kinds[0]?.id ?? "";

  return (
    <form
      className="grid max-w-3xl gap-4"
      onSubmit={(event) => {
        event.preventDefault();

        const data = new FormData(event.currentTarget);
        const title = String(data.get("title") ?? "").trim();
        const dateFrom = String(data.get("dateFrom") ?? "") || null;
        const dateTo = String(data.get("dateTo") ?? "") || null;

        if (!none && spex.length === 0) {
          toast.error(t("spexOrNone"));
          return;
        }
        if (none && !title) {
          toast.error(t("titleRequired"));
          return;
        }
        if (dateFrom && dateTo && dateTo < dateFrom) {
          toast.error(t("dateOrder"));
          return;
        }

        const input = {
          spexIds: spex.map((item) => item.id),
          title: title || null,
          kindId: String(data.get("kindId") ?? "") || null,
          dateFrom,
          dateTo,
          place: String(data.get("place") ?? "") || null,
          description: String(data.get("description") ?? "") || null,
        };

        start(async () => {
          if (album?.id) {
            const id = album.id;
            const result = await confirmWider((widerAudience) => updateAlbumAction(id, input, widerAudience), "save");

            if (result === null) {
              return;
            }
            if (result.ok) {
              toast.success(t("saved"));
              router.refresh();
            } else {
              toast.error(result.message);
            }
          } else {
            const result = await createAlbumAction(input);

            if (result.ok && result.data) {
              track("album-create", { spex: spex.length > 0 });
              toast.success(t("created"));
              router.push(`/manage/albums/${result.data}`);
            } else if (!result.ok) {
              toast.error(result.message);
            }
          }
        });
      }}
    >
      <SpexPicker
        value={spex}
        onChange={setSpex}
        none={none}
        onNoneChange={setNone}
        spexipediaUrl={spexipediaUrl}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="album-kind">{t("kind")}</Label>
          <NativeSelect
            id="album-kind"
            name="kindId"
            defaultValue={album?.kindId ?? defaultKind}
            className="w-full"
          >
            {kinds.map((kind) => (
              <NativeSelectOption
                key={kind.id}
                value={kind.id}
              >
                {kindName(kind, locale)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="album-title">{t("title")}</Label>
          <Input
            id="album-title"
            name="title"
            maxLength={200}
            defaultValue={album?.title ?? ""}
            placeholder={none ? "" : t("titlePlaceholder")}
            required={none}
          />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="album-from">{t("dateFrom")}</Label>
          <DatePicker
            id="album-from"
            name="dateFrom"
            defaultValue={album?.dateFrom ?? ""}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="album-to">{t("dateTo")}</Label>
          <DatePicker
            id="album-to"
            name="dateTo"
            defaultValue={album?.dateTo ?? ""}
          />
          <p className="text-muted-foreground text-xs">{t("dateToHint")}</p>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="album-place">{t("place")}</Label>
        <Input
          id="album-place"
          name="place"
          maxLength={200}
          defaultValue={album?.place ?? ""}
          placeholder={t("placePlaceholder")}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="album-description">{t("description")}</Label>
        <Textarea
          id="album-description"
          name="description"
          maxLength={4000}
          defaultValue={album?.description ?? ""}
          rows={4}
        />
      </div>
      <div>
        <Button
          type="submit"
          disabled={pending}
        >
          {album?.id ? t("save") : t("create")}
        </Button>
      </div>
    </form>
  );
}
