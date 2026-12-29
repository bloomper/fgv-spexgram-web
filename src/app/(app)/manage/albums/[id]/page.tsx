import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ExternalLink } from "lucide-react";
import { Button } from "@bloomper/fgv-web-ui/ui/button";
import { AlbumForm } from "@/components/manage/album-form.client";
import { ItemsManager } from "@/components/manage/items-manager.client";
import { MergeAlbums } from "@/components/manage/merge-albums.client";
import { VisibilityControl } from "@/components/manage/visibility-control.client";
import { TrashAlbum } from "@/components/manage/trash-album.client";
import { VisibilityBadge } from "@/components/gram/visibility-badge";
import { SpexflixHint } from "@/components/gram/spexflix-hint";
import { UploadDropZone, UploadList } from "@/components/upload/uploads.client";
import { RecordHistory } from "@/components/audit/change-log";
import { auditLink } from "@/app/(app)/manage/audit/links";
import { getAlbumsOfSpex, getManageAlbum } from "@/lib/gram/manage.server";
import { mergeCandidates } from "@/lib/gram/merge-candidates";
import { getItem } from "@/lib/gram/gram.server";
import { Pager } from "@/components/gram/pager";
import { Policies } from "@/utils/policy.server";
import { withPolicyPage } from "@/utils/route.server";
import { ID } from "@/utils/ids";
import { toPage } from "@/utils/filters";
import { Page, PageHeader } from "@bloomper/fgv-web-ui/shell/page-header";

/** Items a page of the editor shows; an album can hold thousands. */
const ITEMS_PAGE = 200;

/**
 * An album's edit page: upload by dragging files onto it, its items with bulk changes (a page of them at a time,
 * `?page=`), its visibility, its fields, the trash and its latest changes. `?item=` opens an item of the album, also one
 * on another page.
 */
export default async function ManageAlbumPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ item?: string; page?: string }>;
}) {
  return withPolicyPage(Policies.editor.requireEditor, async () => {
    const { id } = await params;
    const { item: openItemId, page: pageParam } = await searchParams;
    const page = toPage(pageParam);
    const data = ID.test(id) ? await getManageAlbum(id, page, ITEMS_PAGE) : null;
    const album = data?.album;

    if (!album || !data) {
      notFound();
    }

    const pages = Math.max(1, Math.ceil(album.items.totalCount / ITEMS_PAGE));

    // Items moved or trashed can leave a page past the last one
    if (page >= pages) {
      redirect(`/manage/albums/${album.id}${pages > 1 ? `?page=${pages - 1}` : ""}`);
    }

    const t = await getTranslations("ManageAlbum");
    // A members' suggestion is reviewed as a suggestion, and the server refuses to merge it
    const mergeable = !album.trashedAt && !album.suggested;
    const candidates = mergeable
      ? mergeCandidates(album.id, await Promise.all([...new Set(album.spex.map((spex) => spex.id))].map(getAlbumsOfSpex)))
      : [];
    const spexflixUrl = process.env.SPEXFLIX_WEB_URL?.trim().replace(/\/+$/, "") || null;
    const items = album.items.items;
    const wanted = openItemId && ID.test(openItemId) ? openItemId : null;
    const onPage = wanted ? items.find((item) => item.id === wanted) : undefined;
    const fetched = wanted && !onPage ? (await getItem(wanted))?.item : null;
    const openItem = onPage ?? (fetched?.album?.id === album.id ? fetched : null);
    const pageHref = (next: number) => `/manage/albums/${album.id}${next > 0 ? `?page=${next}` : ""}`;

    return (
      <Page variant="content">
        <PageHeader
          title={album.title}
          eyebrow={
            <nav>
              <Link
                href="/manage/albums"
                className="hover:text-link"
              >
                {t("albums")}
              </Link>
            </nav>
          }
          badges={
            <>
              <VisibilityBadge visibility={album.visibility} />
              {album.suggested && <span className="text-muted-foreground text-sm">{t("suggested")}</span>}
              {album.trashedAt && <span className="text-destructive text-sm">{t("inTrash")}</span>}
            </>
          }
          actions={
            <>
              {mergeable && (
                <MergeAlbums
                  albumId={album.id}
                  candidates={candidates}
                  compact
                />
              )}
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link href={`/albums/${album.id}`} />}
              >
                <ExternalLink /> {t("view")}
              </Button>
            </>
          }
        />

        {!album.trashedAt && (
          <section
            aria-labelledby="upload"
            className="space-y-3"
          >
            <h2
              id="upload"
              className="text-lg font-semibold"
            >
              {t("upload")}
            </h2>
            <UploadDropZone
              target={{
                albumId: album.id,
                albumTitle: album.title,
                mode: "items",
                maxBytes: data.limits.maxUploadBytes,
              }}
              hint={<SpexflixHint maxMinutes={data.limits.maxVideoMinutes} />}
            />
            <UploadList albumId={album.id} />
          </section>
        )}

        <section
          aria-labelledby="items"
          className="space-y-3"
        >
          <h2
            id="items"
            className="text-lg font-semibold"
          >
            {t("items", { count: album.items.totalCount })}
          </h2>
          <ItemsManager
            albumId={album.id}
            albumTitle={album.title}
            items={items}
            coverId={album.cover?.id}
            spexflixUrl={spexflixUrl}
            openItem={openItem}
            albumVisibility={album.participantsOnly ? "PARTICIPANTS" : album.visibility}
            maxBytes={data.limits.maxUploadBytes}
          />
          <Pager
            page={page}
            pages={pages}
            hrefOf={pageHref}
          />
        </section>

        <VisibilityControl
          albumId={album.id}
          visibility={album.visibility}
          participantsOnly={album.participantsOnly}
          counts={album.visibilityCounts}
          hasSpex={album.spex.length > 0}
        />

        <section
          aria-labelledby="details"
          className="space-y-3"
        >
          <h2
            id="details"
            className="text-lg font-semibold"
          >
            {t("details")}
          </h2>
          <AlbumForm
            kinds={data.albumKinds}
            spexipediaUrl={process.env.SPEXIPEDIA_WEB_URL?.trim().replace(/\/+$/, "") || null}
            album={{
              id: album.id,
              title: album.title,
              kindId: album.kind.id,
              spex: album.spex,
              dateFrom: album.dateFrom,
              dateTo: album.dateTo,
              place: album.place,
              description: album.description,
            }}
          />
        </section>

        {mergeable && (
          <section
            aria-labelledby="merge"
            className="space-y-3"
          >
            <h2
              id="merge"
              className="text-lg font-semibold"
            >
              {t("merge.heading")}
            </h2>
            <p className="text-muted-foreground text-sm">{t("merge.sectionText")}</p>
            <MergeAlbums
              albumId={album.id}
              candidates={candidates}
            />
          </section>
        )}
        <section
          aria-labelledby="trash"
          className="space-y-3"
        >
          <h2
            id="trash"
            className="text-lg font-semibold"
          >
            {t("trashHeading")}
          </h2>
          <p className="text-muted-foreground text-sm">{album.trashedAt ? t("restoreText") : t("trashText")}</p>
          <TrashAlbum
            albumId={album.id}
            trashed={Boolean(album.trashedAt)}
          />
        </section>

        <RecordHistory
          entityId={album.id}
          path="/manage/audit"
          linkOf={auditLink}
        />
      </Page>
    );
  });
}
