export type CandidateAlbum = {
  id: string;
  title: string;
  dateFrom?: string | null;
  suggested: boolean;
  trashedAt?: string | null;
};

/**
 * The albums to offer for a merge into an album, from the lists of albums of each of its spex: each album once, not
 * the album itself, nor one in the trash or waiting for review (that is reviewed as a suggestion), oldest first.
 */
export function mergeCandidates<T extends CandidateAlbum>(albumId: string, lists: T[][]): T[] {
  return mergeable(albumId, lists.flat()).sort(
    (a, b) => (a.dateFrom ?? "").localeCompare(b.dateFrom ?? "") || a.title.localeCompare(b.title)
  );
}

/**
 * The albums that can be merged into an album, in their order: each once, not the album itself, nor one in the trash
 * or waiting for review. The server merges albums of any spex, so a search may offer any album.
 */
export function mergeable<T extends CandidateAlbum>(albumId: string, albums: T[]): T[] {
  const unique = new Map(albums.map((album) => [album.id, album]));

  unique.delete(albumId);
  return [...unique.values()].filter((album) => !album.trashedAt && !album.suggested);
}

/**
 * The rows of the merge dialog: the albums already chosen (so that a new search does not hide them), then what is
 * shown, the suggested albums (about the same spex) first, each once.
 */
export function mergeRows<T extends { id: string }>(chosen: T[], shown: T[], suggested: Set<string>): T[] {
  const rows = new Map<string, T>();

  for (const album of [
    ...chosen,
    ...shown.filter((album) => suggested.has(album.id)),
    ...shown.filter((album) => !suggested.has(album.id)),
  ]) {
    if (!rows.has(album.id)) {
      rows.set(album.id, album);
    }
  }
  return [...rows.values()];
}
