import { describe, expect, it } from "vitest";
import {
  aspectCrop,
  FULL,
  isWhole,
  mirrorEdit,
  MIN_CROP,
  NO_EDIT,
  resizeCrop,
  rotateCrop,
  rotateEdit,
} from "@/utils/photo-edit";

const LANDSCAPE = { width: 4000, height: 3000 };
const close = (actual: object, expected: object) =>
  Object.entries(expected).forEach(([key, value]) =>
    expect((actual as Record<string, number>)[key]).toBeCloseTo(value as number, 6)
  );

describe("photo edits", () => {
  it("keeps the same part framed when the photo is turned", () => {
    // A part at the top left, turned clockwise, is at the top right
    close(rotateCrop({ x: 0, y: 0, width: 0.5, height: 0.25 }, 90), { x: 0.75, y: 0, width: 0.25, height: 0.5 });
    // Four quarter turns are none
    const crop = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };

    close([90, 90, 90, 90].reduce((c, angle) => rotateCrop(c, angle), crop), crop);
    close(rotateCrop(rotateCrop(crop, 90), 270), crop);
  });

  it("turns a mirrored photo the other way, as the server reads it", () => {
    expect(rotateEdit(NO_EDIT, 90).rotation).toBe(90);
    expect(rotateEdit(NO_EDIT, 270).rotation).toBe(270);

    const mirrored = mirrorEdit(NO_EDIT);

    expect(mirrored.mirrored).toBe(true);
    expect(rotateEdit(mirrored, 90).rotation).toBe(270);
    close(mirrorEdit({ ...NO_EDIT, crop: { x: 0, y: 0, width: 0.25, height: 1 } }).crop, { x: 0.75, width: 0.25 });
  });

  it("knows a crop of the whole photo is none", () => {
    expect(isWhole(FULL)).toBe(true);
    expect(isWhole({ x: 0, y: 0, width: 1, height: 0.9 })).toBe(false);
  });

  it("makes the largest frame of a ratio in the middle", () => {
    // Square in a 4:3 photo: as high as the photo
    close(aspectCrop(1, LANDSCAPE), { x: 0.125, y: 0, width: 0.75, height: 1 });
    // 16:9 in a 4:3 photo: as wide as the photo
    close(aspectCrop(16 / 9, LANDSCAPE), { x: 0, width: 1, height: 0.75 });
  });

  it("moves the frame inside the photo", () => {
    close(resizeCrop({ x: 0.5, y: 0.5, width: 0.4, height: 0.4 }, null, 0.3, -0.7, null, LANDSCAPE), {
      x: 0.6,
      y: 0,
      width: 0.4,
      height: 0.4,
    });
  });

  it("resizes by an edge, never smaller than the least nor outside", () => {
    close(resizeCrop(FULL, [1, 0], -0.4, 0, null, LANDSCAPE), { x: 0, width: 0.6, height: 1 });
    close(resizeCrop(FULL, [-1, -1], 2, 2, null, LANDSCAPE), {
      x: 1 - MIN_CROP,
      y: 1 - MIN_CROP,
      width: MIN_CROP,
      height: MIN_CROP,
    });
    close(resizeCrop({ x: 0.2, y: 0.2, width: 0.5, height: 0.5 }, [1, 1], 0.9, 0.9, null, LANDSCAPE), {
      width: 0.8,
      height: 0.8,
    });
  });

  it("keeps the ratio from the opposite corner, inside the photo", () => {
    const square = resizeCrop(aspectCrop(1, LANDSCAPE), [1, 1], -0.2, 0, 1, LANDSCAPE);

    expect(square.width * LANDSCAPE.width).toBeCloseTo(square.height * LANDSCAPE.height, 6);
    expect(square.x).toBeCloseTo(0.125, 6);
    expect(square.y).toBeCloseTo(0, 6);

    const grown = resizeCrop({ x: 0.5, y: 0.5, width: 0.1, height: 0.1 }, [1, 1], 1, 1, 1, LANDSCAPE);

    expect(grown.x + grown.width).toBeLessThanOrEqual(1 + 1e-9);
    expect(grown.y + grown.height).toBeLessThanOrEqual(1 + 1e-9);
    expect(grown.width * LANDSCAPE.width).toBeCloseTo(grown.height * LANDSCAPE.height, 6);
  });
});
