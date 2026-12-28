import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, type LucideIcon } from "lucide-react";
import { Button } from "@bloomper/fgv-web-ui/ui/button";
import { cn } from "@bloomper/fgv-web-ui/utils";

/**
 * The pages of a list the server pages, looking like the footer of `DataTable` in the other FGV applications: where in
 * the pages the viewer is, then outlined buttons to the first, previous, next and last page (first and last only on wide
 * screens). The buttons are links, so the page is in the address; `page` counts from 0.
 */
export async function Pager({
  page,
  pages,
  hrefOf,
}: {
  page: number;
  pages: number;
  hrefOf: (page: number) => string;
}) {
  const t = await getTranslations("Common");

  if (pages <= 1) {
    return null;
  }

  const canPrevious = page > 0;
  const canNext = page + 1 < pages;
  const button = (label: string, Icon: LucideIcon, target: number, enabled: boolean, wideOnly = false) => {
    const className = cn("h-8 w-8 p-0", wideOnly && "hidden lg:flex");

    return enabled ? (
      <Button
        variant="outline"
        className={className}
        aria-label={label}
        nativeButton={false}
        render={<Link href={hrefOf(target)} />}
      >
        <Icon className="h-4 w-4" />
      </Button>
    ) : (
      <Button
        variant="outline"
        className={className}
        aria-label={label}
        disabled
      >
        <Icon className="h-4 w-4" />
      </Button>
    );
  };

  return (
    <nav
      className="flex items-center justify-end space-x-2 py-4"
      aria-label={t("pages")}
    >
      <p className="text-sm font-medium whitespace-nowrap">{t("pageOf", { page: page + 1, pages })}</p>
      {button(t("firstPage"), ChevronsLeft, 0, canPrevious, true)}
      {button(t("previousPage"), ChevronLeft, page - 1, canPrevious)}
      {button(t("nextPage"), ChevronRight, page + 1, canNext)}
      {button(t("lastPage"), ChevronsRight, pages - 1, canNext, true)}
    </nav>
  );
}
