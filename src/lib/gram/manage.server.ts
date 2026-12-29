import "server-only";

import { graphql } from "@/gql";
import { runMutation, runQuery } from "@/lib/graphql.server";
import { mergeable } from "@/lib/gram/merge-candidates";
import type { AlbumFilter, AlbumInput, ItemInput, ItemsInput, PhotoEditInput, ReportOutcome, Visibility } from "@/gql/graphql";

const ManageAlbumsQuery = graphql(`
    query ManageAlbums($filter: AlbumFilter, $page: Int, $size: Int) {
        albums(filter: $filter, page: $page, size: $size) {
            albums { ...AlbumCardFields suggested lastModifiedAt createdAt }
            totalCount
            page
            size
        }
    }
`);

const ManageAlbumQuery = graphql(`
    query ManageAlbum($id: ID!, $page: Int, $size: Int) {
        album(id: $id) {
            ...AlbumCardFields
            description
            suggested
            participantsOnly
            trashedAt
            createdAt
            lastModifiedAt
            visibilityCounts { visibility count }
            items(page: $page, size: $size) { items { ...ItemFields fileSize trashedAt editPending } totalCount page size }
        }
        albumKinds { id nameSv nameEn isDefault }
        limits { maxUploadBytes maxVideoMinutes }
    }
`);

const MergeCandidatesQuery = graphql(`
    query MergeCandidates($filter: AlbumFilter) {
        albums(filter: $filter, page: 0, size: 100) {
            albums { id title dateFrom dateTo place visibility itemCount suggested trashedAt kind { id nameSv nameEn } }
        }
    }
`);

const MergeSearchQuery = graphql(`
    query MergeSearch($q: String!) {
        search(q: $q, limit: 50) {
            albums { id title dateFrom dateTo place visibility itemCount suggested trashedAt kind { id nameSv nameEn } }
        }
    }
`);

const AlbumKindsQuery = graphql(`
    query AlbumKinds { albumKinds { id nameSv nameEn isDefault position albumCount } }
`);

const AlbumTitlesQuery = graphql(`
    query AlbumTitles {
        albums(page: 0, size: 500) { albums { id title dateFrom visibility } }
    }
`);

const SpexSearchQuery = graphql(`
    query SpexSearch($q: String!) {
        spexSearch(q: $q) { id title year revival parentId categoryName }
    }
`);

const ContributionsQuery = graphql(`
    query Contributions {
        contributions { ...ItemFields fileSize }
        albumSuggestions(open: true) {
            id title suggestedBy status createdAt
            album { id title dateFrom dateTo place description }
        }
    }
`);

const ReportsQuery = graphql(`
    query Reports($open: Boolean) {
        reports(open: $open) {
            id reason message status reporter byVisitor outcome outcomeMessage createdAt handledAt
            item { id caption type visibility effectiveVisibility media { thumbnailUrl expiresAt } album { id title } }
        }
    }
`);

const UnsortedQuery = graphql(`
    query Unsorted { unsorted { date items { ...ItemFields } } }
`);

const TrashQuery = graphql(`
    query Trash {
        trash {
            albums { id title dateFrom trashedAt itemCount }
            items { ...ItemFields trashedAt }
        }
    }
`);

const AlbumsToPublishQuery = graphql(`
    query AlbumsToPublish {
        albumsToPublish {
            album { id title dateFrom dateTo kind { id nameSv nameEn } visibilityCounts { visibility count } }
            items
            held
        }
    }
`);

const AlbumsMergeMutation = graphql(`
    mutation AlbumsMerge($targetId: ID!, $sourceIds: [ID!]!, $widerAudience: Boolean) {
        albumsMerge(targetId: $targetId, sourceIds: $sourceIds, widerAudience: $widerAudience) { album { id } moved trashed }
    }
`);

const AlbumSplitMutation = graphql(`
    mutation AlbumSplit($id: ID!, $itemIds: [ID!]!, $title: String!, $kindId: ID) {
        albumSplit(id: $id, itemIds: $itemIds, title: $title, kindId: $kindId) { id }
    }
`);

const AlbumFromItemsMutation = graphql(`
    mutation AlbumFromItems($title: String!, $dateFrom: String, $itemIds: [ID!]!) {
        albumFromItems(title: $title, dateFrom: $dateFrom, itemIds: $itemIds) { id }
    }
`);

const AlbumCreateMutation = graphql(`
    mutation AlbumCreate($input: AlbumInput!) { albumCreate(input: $input) { id } }
`);
const AlbumUpdateMutation = graphql(`
    mutation AlbumUpdate($id: ID!, $input: AlbumInput!, $widerAudience: Boolean) {
        albumUpdate(id: $id, input: $input, widerAudience: $widerAudience) { id }
    }
`);
const AlbumSetVisibilityMutation = graphql(`
    mutation AlbumSetVisibility($id: ID!, $visibility: Visibility!, $items: Boolean, $widerAudience: Boolean) {
        albumSetVisibility(id: $id, visibility: $visibility, items: $items, widerAudience: $widerAudience) { album { id visibility } skipped }
    }
`);
const AlbumsPublishMutation = graphql(`
    mutation AlbumsPublish($ids: [ID!], $visibility: Visibility) {
        albumsPublish(ids: $ids, visibility: $visibility) { albums items }
    }
`);
const AlbumSetCoverMutation = graphql(`
    mutation AlbumSetCover($id: ID!, $itemId: ID) { albumSetCover(id: $id, itemId: $itemId) { id } }
`);
const AlbumTrashMutation = graphql(`
    mutation AlbumTrash($id: ID!) { albumTrash(id: $id) { id } }
`);
const AlbumRestoreMutation = graphql(`
    mutation AlbumRestore($id: ID!) { albumRestore(id: $id) { id } }
`);
const AlbumDeleteMutation = graphql(`
    mutation AlbumDelete($id: ID!, $keepItems: Boolean) { albumDelete(id: $id, keepItems: $keepItems) }
`);
const ItemsAddMutation = graphql(`
    mutation ItemsAdd($albumId: ID!, $uploadIds: [String!]!) {
        itemsAdd(albumId: $albumId, uploadIds: $uploadIds) {
            uploadId fileName outcome message existingAlbumTitle
            item { id }
            existingItem { id album { id title } }
        }
    }
`);
const ItemPhotoEditQuery = graphql(`
    query ItemPhotoEdit($id: ID!) {
        itemPhotoEdit(id: $id) { rotation mirrored crop { x y width height } sourceUrl sourceWidth sourceHeight }
    }
`);

const ItemEditPhotoMutation = graphql(`
    mutation ItemEditPhoto($id: ID!, $edit: PhotoEditInput!) { itemEditPhoto(id: $id, edit: $edit) { id editPending } }
`);

const ItemReplaceFileMutation = graphql(`
    mutation ItemReplaceFile($id: ID!, $uploadId: String!) { itemReplaceFile(id: $id, uploadId: $uploadId) { id status } }
`);

const ItemUpdateMutation = graphql(`
    mutation ItemUpdate($id: ID!, $input: ItemInput!) { itemUpdate(id: $id, input: $input) { id } }
`);
const ItemsUpdateMutation = graphql(`
    mutation ItemsUpdate($ids: [ID!]!, $input: ItemsInput!, $widerAudience: Boolean) {
        itemsUpdate(ids: $ids, input: $input, widerAudience: $widerAudience) { items { id } skipped }
    }
`);
const ItemsTrashMutation = graphql(`
    mutation ItemsTrash($ids: [ID!]!) { itemsTrash(ids: $ids) { id } }
`);
const ItemsRestoreMutation = graphql(`
    mutation ItemsRestore($ids: [ID!]!) { itemsRestore(ids: $ids) { id } }
`);
const ItemsDeleteMutation = graphql(`
    mutation ItemsDelete($ids: [ID!]!) { itemsDelete(ids: $ids) }
`);
const ContributionsReviewMutation = graphql(`
    mutation ContributionsReview($itemIds: [ID!]!, $accept: Boolean!, $message: String) {
        contributionsReview(itemIds: $itemIds, accept: $accept, message: $message) { id accepted }
    }
`);
const AlbumSuggestionReviewMutation = graphql(`
    mutation AlbumSuggestionReview($id: ID!, $accept: Boolean!, $message: String) {
        albumSuggestionReview(id: $id, accept: $accept, message: $message) { id status }
    }
`);
const ReportHandleMutation = graphql(`
    mutation ReportHandle($id: ID!, $outcome: ReportOutcome!, $message: String) {
        reportHandle(id: $id, outcome: $outcome, message: $message) { id status }
    }
`);
const TrashEmptyMutation = graphql(`
    mutation TrashEmpty { trashEmpty }
`);

export const getManageAlbums = async (filter: AlbumFilter, page: number, size: number) =>
  (await runQuery(ManageAlbumsQuery, { filter, page, size }))?.albums;
export const getManageAlbum = async (id: string, page: number, size: number) =>
  runQuery(ManageAlbumQuery, { id, page, size });
export const getAlbumKinds = async () => (await runQuery(AlbumKindsQuery, {}))?.albumKinds ?? [];
export const getAlbumTitles = async () => (await runQuery(AlbumTitlesQuery, {}))?.albums.albums ?? [];
export const searchSpex = async (q: string) => (await runQuery(SpexSearchQuery, { q }))?.spexSearch ?? [];
export const getContributions = async () => runQuery(ContributionsQuery, {});
export const getReports = async (open: boolean) => (await runQuery(ReportsQuery, { open }))?.reports ?? [];
export const getUnsorted = async () => (await runQuery(UnsortedQuery, {}))?.unsorted ?? [];
export const getTrash = async () => (await runQuery(TrashQuery, {}))?.trash;
export const getAlbumsToPublish = async () => (await runQuery(AlbumsToPublishQuery, {}))?.albumsToPublish ?? [];

/**
 * The albums about a spex or, for an original, its revivals; the candidates for a merge once {@link mergeCandidates}
 * has taken the right ones.
 */
export const getAlbumsOfSpex = async (spexId: string) =>
  (await runQuery(MergeCandidatesQuery, { filter: { spexId } }))?.albums.albums ?? [];

/** Albums of any spex whose title, place or description matches, best match first, to merge into this one. */
export const searchMergeCandidates = async (albumId: string, q: string) =>
  mergeable(albumId, (await runQuery(MergeSearchQuery, { q }))?.search.albums ?? []);

export const albumsMerge = (targetId: string, sourceIds: string[], widerAudience: boolean) =>
  runMutation(AlbumsMergeMutation, { targetId, sourceIds, widerAudience });
export const albumSplit = (id: string, itemIds: string[], title: string, kindId: string | null) =>
  runMutation(AlbumSplitMutation, { id, itemIds, title, kindId });

export const albumCreate = async (input: AlbumInput) =>
  (await runMutation(AlbumCreateMutation, { input }))?.albumCreate;
/** Moves the items into a new album; for participants, of items of albums that are. */
export const albumFromItems = async (title: string, dateFrom: string | null, itemIds: string[]) =>
  (await runMutation(AlbumFromItemsMutation, { title, dateFrom, itemIds }))?.albumFromItems;
export const albumUpdate = (id: string, input: AlbumInput, widerAudience: boolean) =>
  runMutation(AlbumUpdateMutation, { id, input, widerAudience });
export const albumSetVisibility = async (id: string, visibility: Visibility, items: boolean, widerAudience: boolean) =>
  (await runMutation(AlbumSetVisibilityMutation, { id, visibility, items, widerAudience }))?.albumSetVisibility.skipped ?? 0;
/** Publishes the albums given, or every one waiting when ids is null, with their unpublished items. */
export const albumsPublish = async (ids: string[] | null, visibility: Visibility) =>
  (await runMutation(AlbumsPublishMutation, { ids, visibility }))?.albumsPublish ?? { albums: 0, items: 0 };
export const albumSetCover = (id: string, itemId: string | null) => runMutation(AlbumSetCoverMutation, { id, itemId });
export const albumTrash = (id: string) => runMutation(AlbumTrashMutation, { id });
export const albumRestore = (id: string) => runMutation(AlbumRestoreMutation, { id });
export const albumDelete = (id: string, keepItems: boolean) => runMutation(AlbumDeleteMutation, { id, keepItems });
export const itemsAdd = async (albumId: string, uploadIds: string[]) =>
  (await runMutation(ItemsAddMutation, { albumId, uploadIds }))?.itemsAdd ?? [];
export const itemUpdate = (id: string, input: ItemInput) => runMutation(ItemUpdateMutation, { id, input });
/** A photo's edits and its preview without them, for editing it again. */
export const getItemPhotoEdit = async (id: string) => (await runQuery(ItemPhotoEditQuery, { id }))?.itemPhotoEdit ?? null;
export const itemEditPhoto = (id: string, edit: PhotoEditInput) => runMutation(ItemEditPhotoMutation, { id, edit });
/** Replaces the item's file with a finished upload; the old file is deleted and the item processed again. */
export const itemReplaceFile = (id: string, uploadId: string) => runMutation(ItemReplaceFileMutation, { id, uploadId });
export const itemsUpdate = async (ids: string[], input: ItemsInput, widerAudience = false) =>
  (await runMutation(ItemsUpdateMutation, { ids, input, widerAudience }))?.itemsUpdate.skipped ?? 0;
export const itemsTrash = (ids: string[]) => runMutation(ItemsTrashMutation, { ids });
export const itemsRestore = (ids: string[]) => runMutation(ItemsRestoreMutation, { ids });
export const itemsDelete = (ids: string[]) => runMutation(ItemsDeleteMutation, { ids });
export const contributionsReview = (itemIds: string[], accept: boolean, message: string | null) =>
  runMutation(ContributionsReviewMutation, { itemIds, accept, message });
export const albumSuggestionReview = (id: string, accept: boolean, message: string | null) =>
  runMutation(AlbumSuggestionReviewMutation, { id, accept, message });
export const reportHandle = (id: string, outcome: ReportOutcome, message: string | null) =>
  runMutation(ReportHandleMutation, { id, outcome, message });
export const trashEmpty = () => runMutation(TrashEmptyMutation, {});
