import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import React, { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";
import { SubmitButton } from "@/components/submit-button.client";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@bloomper/fgv-web-ui/ui/empty";
import { Input } from "@bloomper/fgv-web-ui/ui/input";
import { Label } from "@bloomper/fgv-web-ui/ui/label";
import { Skeleton } from "@bloomper/fgv-web-ui/ui/skeleton";
import { AlbumGrid } from "@/components/gram/album-card";
import { AlbumFilters } from "@/components/gram/album-filters";
import { Gallery } from "@/components/gram/gallery.client";
import { getMe, getSearchFilters, search, smartSearch } from "@/lib/gram/gram.server";
import { getViewer } from "@/lib/gram/viewer.server";
import { GraphQLRequestError } from "@/lib/graphql.server";
import { loginHref } from "@/utils/auth";
import { filterHref, type FilterSearch, firstValues, toAlbumFilter } from "@/utils/filters";
import { DataEmpty } from "@bloomper/fgv-web-ui/shell/data-empty";
import { Page, PageHeader } from "@bloomper/fgv-web-ui/shell/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Search");

  return {
    title: `${t("title")} – Spexgram`,
    description: t("metaDescription"),
    robots: { index: false, follow: true },
  };
}

/**
 * Search by text across album titles, places, descriptions, captions and photographers, for everyone; members can
 * also search by content (Immich's smart search), narrowed by category, year and kind.
 */
export default async function SearchPage({ searchParams }: { searchParams: Promise<FilterSearch> }) {
  const t = await getTranslations("Search");
  const params = firstValues(await searchParams);
  const q = (params.q ?? "").trim().slice(0, 200);
  const viewer = await getViewer();
  const smart = viewer.member && params.smart === "1";
  const ready = q.length >= 2;
  const tooShort = q.length === 1;
  // Search by content is left out: it streams in below, as Immich may take a while to load its model
  const [result, filters, me] = await Promise.all([
    ready && !smart ? search(q) : Promise.resolve(null),
    smart ? getSearchFilters() : Promise.resolve(null),
    viewer.member ? getMe() : Promise.resolve(null),
  ]);
  const options = { canDownloadOriginals: me?.limits.canDownloadOriginals ?? false, report: viewer.report };

  return (
    <Page variant="content">
      <PageHeader title={ready ? t("resultsFor", { q }) : t("title")} />
      <Form
        action="/search"
        role="search"
        className="flex flex-wrap items-end gap-3"
        key={`${q}-${smart}`}
      >
        <div className="flex min-w-60 flex-1 flex-col gap-1.5">
          <Label htmlFor="search-q">{t("words")}</Label>
          <Input
            id="search-q"
            name="q"
            type="search"
            defaultValue={q}
            maxLength={200}
            aria-invalid={tooShort || undefined}
            aria-describedby={tooShort ? "search-q-error" : undefined}
          />
        </div>
        {viewer.member && (
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input
              type="checkbox"
              name="smart"
              value="1"
              defaultChecked={smart}
              className="accent-primary"
            />
            {t("smart")}
          </label>
        )}
        <SubmitButton>{t("search")}</SubmitButton>
      </Form>
      {tooShort && (
        <p
          id="search-q-error"
          className="text-destructive -mt-4 text-sm"
        >
          {t("tooShort")}
        </p>
      )}
      {viewer.member ? (
        <p className="text-muted-foreground text-sm">{smart ? t("smartHint") : t("textHint")}</p>
      ) : (
        <p className="text-muted-foreground text-sm">
          {t("visitorHint")}{" "}
          <a
            href={loginHref(q ? `/search?q=${encodeURIComponent(q)}` : "/search")}
            className="text-link hover:text-link/80"
          >
            {t("loginForMore")}
          </a>
        </p>
      )}

      {smart && filters && (
        <AlbumFilters
          path="/search"
          search={params}
          categories={filters.categories}
          years={filters.years}
          kinds={filters.albumKinds}
          keep={{ q, smart: "1" }}
        />
      )}

      {!q && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Search />
            </EmptyMedia>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyText")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link
              href="/albums"
              className="text-link hover:text-link/80 text-sm"
            >
              {t("browse")}
            </Link>
          </EmptyContent>
        </Empty>
      )}

      {result && (
        <>
          {result.albums.length > 0 && (
            <section
              aria-labelledby="search-albums"
              className="space-y-3"
            >
              <h2
                id="search-albums"
                className="text-lg font-semibold"
              >
                {t("albums", { count: result.albums.length })}
              </h2>
              <AlbumGrid
                albums={result.albums}
                showVisibility={viewer.editor}
              />
            </section>
          )}
          {result.items.length > 0 && (
            <section
              aria-labelledby="search-items"
              className="space-y-3"
            >
              <h2
                id="search-items"
                className="text-lg font-semibold"
              >
                {t("items", { count: result.items.length })}
              </h2>
              <Gallery
                items={result.items}
                options={options}
                rowHeight={180}
              />
            </section>
          )}
          {result.albums.length === 0 && result.items.length === 0 && (
            <DataEmpty
              title={t("none")}
              description={null}
            />
          )}
        </>
      )}

      {smart && ready && (
        <Suspense
          key={JSON.stringify(params)}
          fallback={<SmartLoading />}
        >
          <SmartResults
            q={q}
            params={params}
            options={options}
          />
        </Suspense>
      )}
      {smart && ready && (
        <p className="text-sm">
          <Link
            href={filterHref("/search", { q })}
            className="text-link hover:text-link/80"
          >
            {t("textInstead")}
          </Link>
        </p>
      )}
    </Page>
  );
}

type GalleryOptions = React.ComponentProps<typeof Gallery>["options"];

/**
 * Results of search by content, which streams in after the rest of the page: a GraphQL error (such as Immich not
 * answering) is shown in place of them.
 */
async function SmartResults({ q, params, options }: { q: string; params: FilterSearch; options: GalleryOptions }) {
  const t = await getTranslations("Search");
  const items = await smartSearch(q, toAlbumFilter(params)).catch((error: unknown) => {
    if (error instanceof GraphQLRequestError) {
      return error;
    }
    throw error;
  });

  if (items instanceof GraphQLRequestError) {
    return (
      <p
        className="text-destructive"
        role="alert"
      >
        {items.message}
      </p>
    );
  }
  return items.length > 0 ? (
    <Gallery
      items={items}
      options={options}
      rowHeight={180}
    />
  ) : (
    <DataEmpty
      title={t("none")}
      description={null}
    />
  );
}

async function SmartLoading() {
  const t = await getTranslations("Search");

  return (
    <div
      className="space-y-3"
      role="status"
    >
      <p className="text-muted-foreground text-sm">{t("smartLoading")}</p>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton
            key={index}
            className="h-[180px] w-60"
          />
        ))}
      </div>
    </div>
  );
}
