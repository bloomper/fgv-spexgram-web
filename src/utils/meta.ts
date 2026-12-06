/** How long a meta description may be before search engines cut it. */
export const META_DESCRIPTION_LENGTH = 155;

/**
 * Text for a meta description: whitespace collapsed and, if longer than `max`, cut at a word with an ellipsis.
 */
export function metaText(text: string | null | undefined, max = META_DESCRIPTION_LENGTH): string | undefined {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();

  if (!clean) {
    return undefined;
  }
  if (clean.length <= max) {
    return clean;
  }

  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  const words = space > max / 2 ? cut.slice(0, space) : cut;

  return `${words.replace(/[\s,.;:–—-]+$/, "")}…`;
}
