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
  const albums = new Map(lists.flat().map((album) => [album.id, album]));

  albums.delete(albumId);
  return [...albums.values()]
    .filter((album) => !album.trashedAt && !album.suggested)
    .sort((a, b) => (a.dateFrom ?? "").localeCompare(b.dateFrom ?? "") || a.title.localeCompare(b.title));
}
