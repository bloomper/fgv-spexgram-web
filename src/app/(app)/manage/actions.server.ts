"use server";

import { revalidatePath } from "next/cache";
import {
  albumCreate,
  albumsMerge,
  albumSplit,
  albumDelete,
  albumFromItems,
  albumRestore,
  albumSetCover,
  albumSetVisibility,
  albumsPublish,
  albumSuggestionReview,
  albumTrash,
  albumUpdate,
  contributionsReview,
  getAlbumTitles,
  getItemPhotoEdit,
  itemEditPhoto,
  itemReplaceFile,
  searchMergeCandidates,
  itemsDelete,
  itemsRestore,
  itemsTrash,
  itemsUpdate,
  itemUpdate,
  reportHandle,
  searchSpex,
  trashEmpty,
} from "@/lib/gram/manage.server";
import { type ActionResult, toActionResult } from "@/lib/graphql.server";
import type { AlbumInput, ItemInput, ItemsInput, PhotoEditInput, ReportOutcome, Visibility } from "@/gql/graphql";
import { withPolicyAction } from "@/utils/route.server";
import { Policies } from "@/utils/policy.server";
import { ID, UPLOAD_ID } from "@/utils/ids";

/** An item's own visibility; only an album is for participants. */
const VISIBILITIES: ReadonlySet<string> = new Set(["UNPUBLISHED", "MEMBERS", "PUBLIC"]);
const ALBUM_VISIBILITIES: ReadonlySet<string> = new Set([...VISIBILITIES, "PARTICIPANTS"]);
const OUTCOMES: ReadonlySet<string> = new Set(["REMOVED", "CORRECTED", "KEPT"]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const MAX_IDS = 500;
/** The most albums the server publishes by id in one call. */
const MAX_PUBLISH = 1000;

function requireId(id: string | null | undefined) {
  if (!id || !ID.test(id)) {
    throw new Error("Invalid id");
  }
}

function requireIds(ids: string[]) {
  if (ids.length === 0 || ids.length > MAX_IDS) {
    throw new Error("Invalid ids");
  }
  ids.forEach(requireId);
}

function requireVisibility(visibility: string | null | undefined) {
  if (visibility && !VISIBILITIES.has(visibility)) {
    throw new Error("Invalid visibility");
  }
}

/** Everything that shows albums and items; album pages are rendered again when next opened. */
function changed(albumIds: (string | null | undefined)[] = []) {
  revalidatePath("/manage", "layout");
  revalidatePath("/albums");
  revalidatePath("/");
  revalidatePath("/photos");
  for (const id of albumIds.filter(Boolean)) {
    revalidatePath(`/albums/${id}`);
  }
}

const editor = <T>(work: () => Promise<T>) =>
  withPolicyAction(Policies.editor.requireEditor, () => toActionResult(work));
const admin = <T>(work: () => Promise<T>) => withPolicyAction(Policies.admin.requireAdmin, () => toActionResult(work));

function cleanAlbum(input: AlbumInput): AlbumInput {
  (input.spexIds ?? []).forEach(requireId);
  if (input.kindId) {
    requireId(input.kindId);
  }
  if ((input.dateFrom && !DAY.test(input.dateFrom)) || (input.dateTo && !DAY.test(input.dateTo))) {
    throw new Error("Invalid date");
  }
  return {
    spexIds: input.spexIds ?? [],
    title: input.title?.trim().slice(0, 200) || null,
    kindId: input.kindId || null,
    dateFrom: input.dateFrom || null,
    dateTo: input.dateTo || null,
    place: input.place?.trim().slice(0, 200) || null,
    description: input.description?.trim().slice(0, 4000) || null,
  };
}

export async function searchSpexAction(q: string) {
  return editor(async () => searchSpex(q.slice(0, 100)));
}

export async function albumTitlesAction() {
  return editor(async () => getAlbumTitles());
}

export type MergeResult = { moved: number; trashed: number };

/** Albums of any spex to merge into this one, by words of their title, place or description. */
export async function searchMergeCandidatesAction(albumId: string, q: string) {
  requireId(albumId);
  return editor(async () => searchMergeCandidates(albumId, q.trim().slice(0, 100)));
}

/**
 * Merges the other albums into this one: their items move here, and they go to the trash. An album for participants is
 * merged into one more people see only when `widerAudience` confirms it (see `useWiderAudience`).
 */
export async function mergeAlbumsAction(
  targetId: string,
  sourceIds: string[],
  widerAudience = false
): Promise<ActionResult<MergeResult | undefined>> {
  requireId(targetId);
  requireIds(sourceIds);
  return editor(async () => {
    const result = await albumsMerge(targetId, sourceIds, widerAudience === true);

    changed([targetId, ...sourceIds]);
    return result?.albumsMerge;
  });
}

/** Moves the items into a new, unpublished album (for participants when this one is); returns its id. */
export async function splitAlbumAction(
  albumId: string,
  itemIds: string[],
  title: string,
  kindId: string | null = null
): Promise<ActionResult<string | undefined>> {
  requireId(albumId);
  requireIds(itemIds);
  if (kindId) {
    requireId(kindId);
  }
  return editor(async () => {
    const result = await albumSplit(albumId, itemIds, title.slice(0, 255), kindId);

    changed([albumId, result?.albumSplit.id]);
    return result?.albumSplit.id;
  });
}

export async function createAlbumAction(input: AlbumInput): Promise<ActionResult<string | undefined>> {
  const clean = cleanAlbum(input);

  return editor(async () => {
    const created = await albumCreate(clean);

    changed();
    return created?.id;
  });
}

/** Changes an album's fields; a spex is added to an album for participants only when `widerAudience` confirms it. */
export async function updateAlbumAction(
  id: string,
  input: AlbumInput,
  widerAudience = false
): Promise<ActionResult<null>> {
  requireId(id);
  const clean = cleanAlbum(input);

  return editor(async () => {
    await albumUpdate(id, clean, widerAudience === true);
    changed([id]);
    return null;
  });
}

/**
 * The data is how many items kept their visibility because an open report hides them. An album for participants is
 * published for more people only when `widerAudience` confirms it.
 */
export async function setAlbumVisibilityAction(
  id: string,
  visibility: Visibility,
  items: boolean,
  widerAudience = false
): Promise<ActionResult<number>> {
  requireId(id);
  if (!ALBUM_VISIBILITIES.has(visibility)) {
    throw new Error("Invalid visibility");
  }
  return editor(async () => {
    const skipped = await albumSetVisibility(id, visibility, items, widerAudience === true);

    changed([id]);
    return skipped;
  });
}

/**
 * Publishes the unpublished albums given, or every one waiting when ids is null, for members or the public, each with
 * its unpublished items; contributions waiting for review and reported items are left to their own review.
 */
export async function publishAlbumsAction(
  ids: string[] | null,
  visibility: Visibility
): Promise<ActionResult<{ albums: number; items: number }>> {
  if (ids !== null) {
    if (ids.length === 0 || ids.length > MAX_PUBLISH) {
      throw new Error("Invalid ids");
    }
    ids.forEach(requireId);
  }
  if (visibility !== "MEMBERS" && visibility !== "PUBLIC") {
    throw new Error("Invalid visibility");
  }
  return editor(async () => {
    const published = await albumsPublish(ids, visibility);

    changed(ids ?? []);
    return { albums: published.albums, items: published.items };
  });
}

export async function setCoverAction(id: string, itemId: string | null): Promise<ActionResult<null>> {
  requireId(id);
  if (itemId) {
    requireId(itemId);
  }
  return editor(async () => {
    await albumSetCover(id, itemId);
    changed([id]);
    return null;
  });
}

export async function trashAlbumAction(id: string, trashed: boolean): Promise<ActionResult<null>> {
  requireId(id);
  return editor(async () => {
    await (trashed ? albumTrash(id) : albumRestore(id));
    changed([id]);
    return null;
  });
}

export async function deleteAlbumAction(id: string, keepItems: boolean): Promise<ActionResult<null>> {
  requireId(id);
  return admin(async () => {
    await albumDelete(id, keepItems);
    changed();
    return null;
  });
}

export async function updateItemAction(
  id: string,
  albumId: string | null,
  input: ItemInput
): Promise<ActionResult<null>> {
  requireId(id);
  if (input.takenAt && !LOCAL_TIME.test(input.takenAt)) {
    throw new Error("Invalid date");
  }

  const hasPosition = typeof input.latitude === "number" && typeof input.longitude === "number";

  return editor(async () => {
    await itemUpdate(id, {
      caption: input.caption?.trim().slice(0, 2000) || null,
      photographer: input.photographer?.trim().slice(0, 200) || null,
      takenAt: input.takenAt ? (input.takenAt.length === 16 ? `${input.takenAt}:00` : input.takenAt) : null,
      latitude: hasPosition ? input.latitude : null,
      longitude: hasPosition ? input.longitude : null,
    });
    changed([albumId]);
    revalidatePath(`/items/${id}`);
    return null;
  });
}

/** A photo's edits and its preview without them, for the photo editor. */
export async function photoEditAction(id: string) {
  requireId(id);
  return editor(async () => getItemPhotoEdit(id));
}

const fraction = (value: number) => Number.isFinite(value) && value >= 0 && value <= 1;

/**
 * Turns, mirrors and crops a photo, replacing its earlier edits; no edits undo them. Immich makes the edited
 * thumbnails in a while, and the item shows the old ones until then.
 */
export async function editPhotoAction(
  id: string,
  albumId: string | null,
  edit: PhotoEditInput
): Promise<ActionResult<null>> {
  requireId(id);

  const rotation = edit.rotation ?? 0;
  const crop = edit.crop ?? null;

  if (![0, 90, 180, 270].includes(rotation)) {
    throw new Error("Invalid rotation");
  }
  if (crop && ![crop.x, crop.y, crop.width, crop.height].every(fraction)) {
    throw new Error("Invalid crop");
  }
  return editor(async () => {
    await itemEditPhoto(id, {
      rotation,
      mirrored: Boolean(edit.mirrored),
      crop: crop && { x: crop.x, y: crop.y, width: crop.width, height: crop.height },
    });
    changed([albumId]);
    revalidatePath(`/items/${id}`);
    return null;
  });
}

/** Replaces an item's file with a finished tus upload; Immich processes it again, and the old file is deleted. */
export async function replaceFileAction(id: string, albumId: string, uploadId: string): Promise<ActionResult<null>> {
  requireId(id);
  requireId(albumId);
  if (!UPLOAD_ID.test(uploadId)) {
    throw new Error("Invalid upload");
  }
  return editor(async () => {
    await itemReplaceFile(id, uploadId);
    changed([albumId]);
    revalidatePath(`/items/${id}`);
    return null;
  });
}

/**
 * Changes many items at once: caption, credit, visibility or album (which also sorts unsorted items). The data is how
 * many items kept their visibility because an open report hides them. Items leave an album for participants for one more
 * people see only when `widerAudience` confirms it (see `useWiderAudience`).
 */
export async function updateItemsAction(
  ids: string[],
  input: ItemsInput,
  albumIds: string[] = [],
  widerAudience = false
): Promise<ActionResult<number>> {
  requireIds(ids);
  requireVisibility(input.visibility);
  if (input.takenDate && !DAY.test(input.takenDate)) {
    throw new Error("Invalid date");
  }
  if (input.albumId) {
    requireId(input.albumId);
  }
  return editor(async () => {
    const skipped = await itemsUpdate(
      ids,
      {
        caption: input.caption === undefined || input.caption === null ? null : input.caption.trim().slice(0, 2000),
        photographer:
          input.photographer === undefined || input.photographer === null
            ? null
            : input.photographer.trim().slice(0, 200),
        visibility: input.visibility ?? null,
        albumId: input.albumId ?? null,
        takenDate: input.takenDate ?? null,
      },
      widerAudience === true
    );

    changed([...albumIds, input.albumId]);
    return skipped;
  });
}

export async function trashItemsAction(
  ids: string[],
  trashed: boolean,
  albumIds: string[] = []
): Promise<ActionResult<null>> {
  requireIds(ids);
  return editor(async () => {
    await (trashed ? itemsTrash(ids) : itemsRestore(ids));
    changed(albumIds);
    return null;
  });
}

export async function deleteItemsAction(ids: string[]): Promise<ActionResult<null>> {
  requireIds(ids);
  return admin(async () => {
    await itemsDelete(ids);
    changed();
    return null;
  });
}

export async function emptyTrashAction(): Promise<ActionResult<null>> {
  return admin(async () => {
    await trashEmpty();
    changed();
    return null;
  });
}

/**
 * Creates an album from items, unsorted or of other albums: for participants when some are from an album that is, else
 * unpublished. The data is the album's id.
 */
export async function albumFromItemsAction(
  title: string,
  dateFrom: string | null,
  ids: string[]
): Promise<ActionResult<string | undefined>> {
  requireIds(ids);
  if (dateFrom && !DAY.test(dateFrom)) {
    throw new Error("Invalid date");
  }
  return editor(async () => {
    const created = await albumFromItems(title.trim().slice(0, 200), dateFrom, ids);

    changed([created?.id]);
    return created?.id;
  });
}

export async function reviewContributionsAction(
  itemIds: string[],
  accept: boolean,
  message: string | null
): Promise<ActionResult<null>> {
  requireIds(itemIds);
  return editor(async () => {
    await contributionsReview(itemIds, accept, message?.trim().slice(0, 2000) || null);
    changed();
    return null;
  });
}

export async function reviewSuggestionAction(
  id: string,
  accept: boolean,
  message: string | null
): Promise<ActionResult<null>> {
  requireId(id);
  return editor(async () => {
    await albumSuggestionReview(id, accept, message?.trim().slice(0, 2000) || null);
    changed();
    return null;
  });
}

export async function handleReportAction(
  id: string,
  outcome: ReportOutcome,
  message: string | null
): Promise<ActionResult<null>> {
  requireId(id);
  if (!OUTCOMES.has(outcome)) {
    throw new Error("Invalid outcome");
  }
  return editor(async () => {
    await reportHandle(id, outcome, message?.trim().slice(0, 2000) || null);
    changed();
    return null;
  });
}
