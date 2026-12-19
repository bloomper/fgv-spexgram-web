import { getLocale, getTranslations } from "next-intl/server";
import { FilterBar, FilterReset, FilterSelect } from "@bloomper/fgv-web-ui/shell/url-filters";
import { kindName } from "@/utils/format";
import { decadesOf, type FilterSearch } from "@/utils/filters";

type Props = {
  search: FilterSearch;
  categories: { id: string; name: string }[];
  years: number[];
  kinds: { id: string; nameSv: string; nameEn: string; albumCount?: number }[];
  spex?: { id: string; title?: string | null; year?: number | null; revival?: boolean | null }[];
  /** Editors filter by visibility too. */
  editor?: boolean;
};

const FILTERS = ["category", "kind", "decade", "year", "spex", "place", "visibility"] as const;

/**
 * Filters for albums (category, kind, decade, year, spex, and visibility for editors) that apply at once and travel in
 * the address, as in the other applications. The rest of the address, e.g. the search words, is kept.
 */
export async function AlbumFilters({ search, categories, years, kinds, spex, editor }: Props) {
  const t = await getTranslations("Albums");
  const locale = await getLocale();
  // Kinds are configured by admins; those without albums are not offered
  const used = kinds.filter((kind) => kind.albumCount !== 0 || kind.id === search.kind);

  return (
    <FilterBar
      label={t("filters")}
      values={search}
    >
      <FilterSelect
        name="category"
        label={t("category")}
        allLabel={t("allCategories")}
        options={categories.map((category) => ({ value: category.id, label: category.name }))}
      />
      <FilterSelect
        name="kind"
        label={t("kind")}
        allLabel={t("allKinds")}
        options={used.map((kind) => ({ value: kind.id, label: kindName(kind, locale) }))}
      />
      <FilterSelect
        name="decade"
        label={t("decade")}
        allLabel={t("allDecades")}
        options={decadesOf(years).map((decade) => ({ value: String(decade), label: t("decadeName", { decade }) }))}
        clears={["year"]}
      />
      <FilterSelect
        name="year"
        label={t("year")}
        allLabel={t("allYears")}
        options={years.map((year) => ({ value: String(year), label: String(year) }))}
        clears={["decade"]}
      />
      {spex && (
        <FilterSelect
          name="spex"
          label={t("spex")}
          allLabel={t("allSpex")}
          options={spex.map((item) => ({
            value: item.id,
            label: `${[item.title, item.year].filter(Boolean).join(" ")}${item.revival ? ` (${t("revival")})` : ""}`,
          }))}
        />
      )}
      {editor && (
        <FilterSelect
          name="visibility"
          label={t("visibility")}
          allLabel={t("allVisibilities")}
          options={(["UNPUBLISHED", "PARTICIPANTS", "MEMBERS", "PUBLIC"] as const).map((value) => ({
            value,
            label: t(`visibilities.${value}`),
          }))}
        />
      )}
      <FilterReset
        names={[...FILTERS]}
        label={t("reset")}
      />
    </FilterBar>
  );
}
