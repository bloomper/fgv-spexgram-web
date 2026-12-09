import { describe, expect, it } from "vitest";
import { mergeable, mergeCandidates, mergeRows } from "@/lib/gram/merge-candidates";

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

describe("mergeable", () => {
  it("keeps the order of a search, without the album itself, the trash or suggestions", () => {
    const found = [
      album("4", "Nobel 1975"),
      album("1", "Nobel 1975 – premiären"),
      album("3", "Nobel 1975 – förslag", null, { suggested: true }),
      album("2", "Nobel 1975 – sittning", "1975-02-15"),
      album("4", "Nobel 1975"),
    ];

    expect(mergeable("1", found).map((a) => a.id)).toEqual(["4", "2"]);
  });
});

describe("mergeRows", () => {
  it("keeps the chosen albums first, then the suggested ones, each once", () => {
    const rows = mergeRows([album("c", "C")], [album("a", "A"), album("b", "B"), album("c", "C")], new Set(["b"]));

    expect(rows.map((row) => row.id)).toEqual(["c", "b", "a"]);
  });

  it("shows the chosen albums when a search finds none of them", () => {
    expect(mergeRows([album("x", "X")], [], new Set()).map((row) => row.id)).toEqual(["x"]);
  });
});
