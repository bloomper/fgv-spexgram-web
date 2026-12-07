import { getTranslations } from "next-intl/server";
import { BulkPublish } from "@/components/manage/bulk-publish.client";
import { getAlbumsToPublish } from "@/lib/gram/manage.server";
import { Policies } from "@/utils/policy.server";
import { withPolicyPage } from "@/utils/route.server";
import { Page, PageHeader } from "@bloomper/fgv-web-ui/shell/page-header";

/**
 * Unpublished albums, e.g. after an import, to publish several or all at once with their unpublished items.
 * Members' suggestions, contributions waiting for review and reported items are left to their own review.
 */
export default async function BulkPublishPage() {
  return withPolicyPage(Policies.editor.requireEditor, async () => {
    const t = await getTranslations("BulkPublish");
    const albums = await getAlbumsToPublish();

    return (
      <Page variant="content">
        <PageHeader
          title={t("title")}
          description={t("description")}
        />
        <BulkPublish
          albums={albums.map(({ album, items, held }) => ({
            id: album.id,
            title: album.title,
            dateFrom: album.dateFrom,
            dateTo: album.dateTo,
            kind: album.kind,
            items,
            held,
            public: album.visibilityCounts.find((count) => count.visibility === "PUBLIC")?.count ?? 0,
          }))}
        />
      </Page>
    );
  });
}
