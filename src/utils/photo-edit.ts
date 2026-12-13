/**
 * A photo's edits as the editor sees them, the same as the server's `PhotoEdit`: turned clockwise, then mirrored left
 * to right, then the part kept, in fractions (0 to 1) of what the turning and mirroring gave.
 */
export type Crop = { x: number; y: number; width: number; height: number };
export type Edit = { rotation: number; mirrored: boolean; crop: Crop };
export type Size = { width: number; height: number };

export const FULL: Crop = { x: 0, y: 0, width: 1, height: 1 };
export const NO_EDIT: Edit = { rotation: 0, mirrored: false, crop: FULL };

/** The smallest frame, in fractions of each side. */
export const MIN_CROP = 0.05;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Whether the crop keeps all of the photo, so is none. */
export function isWhole(crop: Crop): boolean {
  return crop.x <= 0.001 && crop.y <= 0.001 && crop.width >= 0.999 && crop.height >= 0.999;
}

/** The same part of the photo once it is turned clockwise by the angle (90, 180 or 270). */
export function rotateCrop(crop: Crop, angle: number): Crop {
  const { x, y, width, height } = crop;

  switch (((angle % 360) + 360) % 360) {
    case 90:
      return { x: 1 - y - height, y: x, width: height, height: width };
    case 180:
      return { x: 1 - x - width, y: 1 - y - height, width, height };
    case 270:
      return { x: y, y: 1 - x - width, width: height, height: width };
    default:
      return crop;
  }
}

/** The same part of the photo once it is mirrored left to right. */
export function mirrorCrop(crop: Crop): Crop {
  return { ...crop, x: 1 - crop.x - crop.width };
}

/**
 * Turns what the editor sees clockwise by the angle, keeping the same part framed. Turning a mirrored photo clockwise
 * is mirroring one turned the other way.
 */
export function rotateEdit(edit: Edit, angle: number): Edit {
  const rotation = (((edit.mirrored ? edit.rotation - angle : edit.rotation + angle) % 360) + 360) % 360;

  return { rotation, mirrored: edit.mirrored, crop: rotateCrop(edit.crop, angle) };
}

/** Mirrors what the editor sees left to right, keeping the same part framed. */
export function mirrorEdit(edit: Edit): Edit {
  return { ...edit, mirrored: !edit.mirrored, crop: mirrorCrop(edit.crop) };
}

/** The largest frame of the ratio (width to height, in pixels) in the middle of the photo as it is shown. */
export function aspectCrop(ratio: number, shown: Size): Crop {
  let width = shown.width;
  let height = width / ratio;

  if (height > shown.height) {
    height = shown.height;
    width = height * ratio;
  }
  return {
    x: (1 - width / shown.width) / 2,
    y: (1 - height / shown.height) / 2,
    width: width / shown.width,
    height: height / shown.height,
  };
}

/**
 * The frame moved by (dx, dy), in fractions of the photo, by its inside (handle null) or a handle: [-1|0|1, -1|0|1]
 * says which edges it moves, -1 the left or top. With a ratio (width to height, in pixels) a corner keeps it, from
 * the opposite corner. The frame stays inside the photo and at least {@link MIN_CROP} of each side.
 */
export function resizeCrop(
  crop: Crop,
  handle: readonly [number, number] | null,
  dx: number,
  dy: number,
  ratio: number | null,
  shown: Size
): Crop {
  if (handle === null) {
    return {
      ...crop,
      x: clamp(crop.x + dx, 0, 1 - crop.width),
      y: clamp(crop.y + dy, 0, 1 - crop.height),
    };
  }

  const [hx, hy] = handle;
  const left = crop.x;
  const right = crop.x + crop.width;
  const top = crop.y;
  const bottom = crop.y + crop.height;

  if (ratio === null || hx === 0 || hy === 0) {
    const l = hx < 0 ? clamp(left + dx, 0, right - MIN_CROP) : left;
    const r = hx > 0 ? clamp(right + dx, left + MIN_CROP, 1) : right;
    const t = hy < 0 ? clamp(top + dy, 0, bottom - MIN_CROP) : top;
    const b = hy > 0 ? clamp(bottom + dy, top + MIN_CROP, 1) : bottom;

    return { x: l, y: t, width: r - l, height: b - t };
  }

  // From the opposite corner, in pixels, so that the ratio holds
  const ax = hx > 0 ? left : right;
  const ay = hy > 0 ? top : bottom;
  let w = Math.max(MIN_CROP, hx > 0 ? right + dx - ax : ax - (left + dx)) * shown.width;
  let h = Math.max(MIN_CROP, hy > 0 ? bottom + dy - ay : ay - (top + dy)) * shown.height;

  if (w / h > ratio) {
    w = h * ratio;
  } else {
    h = w / ratio;
  }

  const fit = Math.min(1, ((hx > 0 ? 1 - ax : ax) * shown.width) / w, ((hy > 0 ? 1 - ay : ay) * shown.height) / h);
  const width = (w * fit) / shown.width;
  const height = (h * fit) / shown.height;

  return { x: hx > 0 ? ax : ax - width, y: hy > 0 ? ay : ay - height, width, height };
}
