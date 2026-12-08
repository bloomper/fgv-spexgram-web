import { describe, expect, it } from "vitest";
import { mergeCandidates } from "@/lib/gram/merge-candidates";

const album = (id: string, title: string, dateFrom: string | null = null, extra: object = {}) => ({
  id,
  title,
  dateFrom,
  suggested: false,
  trashedAt: null,
  ...extra,
});

describe("mergeCandidates", () => {
  it("offers each album once, oldest first, and never the album itself", () => {
    const lists = [
      [album("1", "Snorre 2022"), album("2", "Snorre 2022 – Lina", "2022-04-02"), album("3", "Snorre 1995", "1995-04-07")],
      [album("2", "Snorre 2022 – Lina", "2022-04-02"), album("4", "Snorre 2022 – Dan", "2022-04-01")],
    ];

    expect(mergeCandidates("1", lists).map((a) => a.id)).toEqual(["3", "4", "2"]);
  });

  it("leaves out albums in the trash and suggestions waiting for review", () => {
    const lists = [
      [
        album("2", "A", null, { trashedAt: "2026-12-01T00:00:00Z" }),
        album("3", "B", null, { suggested: true }),
        album("4", "C"),
      ],
    ];

    expect(mergeCandidates("1", lists).map((a) => a.id)).toEqual(["4"]);
  });
});
