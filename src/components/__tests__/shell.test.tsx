import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SidebarProvider } from "@bloomper/fgv-web-ui/ui/sidebar";
import { TooltipProvider } from "@bloomper/fgv-web-ui/ui/tooltip";
import { AppSidebar } from "@/components/app-sidebar.client";
import { SiteHeader } from "@/components/site-header.client";
import { AboutPage } from "@/components/about-page.client";
import { SupportPage } from "@/components/support-page.client";
import { HeaderSearch } from "@/components/header-search.client";
import { LoginButton } from "@/components/login-button.client";
import { NavSecondary } from "@bloomper/fgv-web-ui/shell/sidebar-parts";
import { LinkSegments, LinkTabs } from "@bloomper/fgv-web-ui/shell/link-tabs";
import { DataEmpty } from "@bloomper/fgv-web-ui/shell/data-empty";
import { HomeSection } from "@/components/home-section";
import { Logo } from "@bloomper/fgv-web-ui/shell/logo";
import { LogoText } from "@bloomper/fgv-web-ui/shell/logo-text";
import { Umami } from "@/components/umami";
import { AlbumCard, AlbumGrid } from "@/components/gram/album-card";
import { AlbumFilters } from "@/components/gram/album-filters";
import { KindChips } from "@/components/gram/kind-chips";
import { Pager } from "@/components/gram/pager";
import { SpexflixHint } from "@/components/gram/spexflix-hint";
import { VisibilityBadge } from "@/components/gram/visibility-badge";
import type { AlbumCardFieldsFragment } from "@/gql/graphql";

const mocks = vi.hoisted(() => ({ push: vi.fn(), pathname: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ push: mocks.push, refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams("q=finalen"),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children?: ReactNode; href: string }) => (
    <a
      href={href}
      {...rest}
    >
      {children}
    </a>
  ),
}));
vi.mock("next/script", () => ({ default: (props: { src: string }) => <script data-src={props.src} /> }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${JSON.stringify(values)}` : key,
  getLocale: async () => "sv",
}));
vi.mock("@bloomper/fgv-web-ui/hooks/use-is-client", () => ({ useIsClient: () => true }));
vi.mock("@/components/nav-user.client", () => ({ NavUser: () => <span>nav-user</span> }));
vi.mock("@bloomper/fgv-web-ui/shell/app-switcher", () => ({
  AppSwitcher: ({ title }: { title: string }) => <span>{title}</span>,
}));
vi.mock("@/components/upload/uploads.client", () => ({ UploadIndicator: () => null }));
// The language menu is tested in @bloomper/fgv-web-ui, with the shell provider it needs
vi.mock("@bloomper/fgv-web-ui/shell/toggles", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@bloomper/fgv-web-ui/shell/toggles")>()),
  LanguageToggle: () => null,
}));

const album = (fields: Partial<AlbumCardFieldsFragment> = {}) =>
  ({
    id: "a1",
    title: "Nobel 1975",
    dateFrom: "1975-02-14",
    dateTo: null,
    place: "Kårhuset",
    visibility: "MEMBERS",
    itemCount: 12,
    kind: { id: "k1", nameSv: "Föreställning", nameEn: "Show" },
    spex: [],
    cover: {
      id: "i1",
      caption: null,
      type: "PHOTO",
      width: 4,
      height: 3,
      effectiveVisibility: "MEMBERS",
      media: { thumbnailUrl: "t", previewUrl: "p", expiresAt: "2100-01-01T00:00:00Z" },
    },
    ...fields,
  }) as unknown as AlbumCardFieldsFragment;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the shell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pathname = "/";
  });

  it("shows each role the pages it opens, and visitors the public ones", () => {
    const sidebar = (roles: ("USER" | "EDITOR" | "ADMIN")[], user: { name: string; email: string } | null) =>
      render(
        <TooltipProvider>
          <SidebarProvider>
            <AppSidebar
              roles={roles}
              accountUrl="https://auth/account"
              user={user as never}
            />
          </SidebarProvider>
        </TooltipProvider>
      );

    const visitor = sidebar([], null);
    const visitorLinks = screen.getAllByRole("link").length;
    visitor.unmount();

    mocks.pathname = "/manage/albums";
    sidebar(["USER", "EDITOR", "ADMIN"], { name: "Sara", email: "sara@example.org" });
    expect(screen.getAllByRole("link").length).toBeGreaterThan(visitorLinks);
    expect(screen.getByText("nav-user")).toBeInTheDocument();
  });

  it("has a header with the menu button, search and login", async () => {
    render(
      <TooltipProvider>
        <SidebarProvider>
          <SiteHeader
            applications={[]}
            loggedIn={false}
          />
        </SidebarProvider>
      </TooltipProvider>
    );
    await userEvent.click(screen.getByRole("button", { name: "showMenu" }));
    expect(screen.getAllByRole("link", { name: /login/i }).length).toBeGreaterThan(0);
  });

  it("searches from the header", async () => {
    render(<HeaderSearch />);
    const field = screen.getByRole("searchbox");

    expect(field).toHaveValue("finalen");
    await userEvent.clear(field);
    await userEvent.type(field, "kören{enter}");
    expect(mocks.push).toHaveBeenCalledWith("/search?q=k%C3%B6ren");
    await userEvent.clear(field);
    await userEvent.type(field, "{enter}");
    expect(mocks.push).toHaveBeenLastCalledWith("/search");
  });

  it("logs in back to the page", () => {
    mocks.pathname = "/albums/a1";
    render(
      <>
        <LoginButton />
        <LoginButton
          compact
          size="default"
        />
      </>
    );
    expect(screen.getAllByRole("link")[0].getAttribute("href")).toContain(encodeURIComponent("/albums/a1"));
  });

  it("renders the about and support pages, the secondary links and small pieces", () => {
    render(
      <SidebarProvider>
        <AboutPage feedbackEmail="feedback@example.org" />
        <SupportPage supportEmail="support@example.org" />
        <NavSecondary items={[{ title: "Om", url: "/about", icon: Info }]} />
        <LinkTabs
          label="Rankning"
          items={[
            { href: "/a", label: "A", active: true },
            { href: "/b", label: "B", active: false },
          ]}
        />
        <LinkSegments
          label="Typ"
          items={[{ href: "/c", label: "C", active: false }]}
        />
        <DataEmpty
          title="Inget"
          description="Här finns inget"
        />
        <HomeSection
          id="s"
          title="Senaste"
          more={{ href: "/albums", label: "Alla" }}
        >
          innehåll
        </HomeSection>
        <Logo />
        <LogoText />
        <VisibilityBadge visibility="PUBLIC" />
        <VisibilityBadge visibility="MEMBERS" />
        <VisibilityBadge visibility="UNPUBLISHED" />
      </SidebarProvider>
    );
    expect(screen.getByRole("link", { name: "A" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Alla" })).toHaveAttribute("href", "/albums");
    expect(screen.getAllByText(/support@example.org|feedback@example.org/).length).toBeGreaterThan(0);
  });

  it("renders album cards", () => {
    render(
      <>
        <AlbumCard
          album={album()}
          showVisibility
        />
        <AlbumGrid
          albums={[album({ id: "a2", cover: null, dateFrom: null, place: null } as never)]}
          hrefOf={(a) => `/manage/albums/${a.id}`}
        />
      </>
    );
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("href", "/albums/a1");
    expect(screen.getAllByRole("link")[1]).toHaveAttribute("href", "/manage/albums/a2");
  });
});

describe("server components", () => {
  it("filter albums and keep hidden fields", async () => {
    render(
      await AlbumFilters({
        path: "/albums",
        search: { category: "c1", year: "1975" },
        categories: [{ id: "c1", name: "Chalmersspexet" }],
        years: [1975],
        kinds: [{ id: "k1", nameSv: "Fest", nameEn: "Party" }],
        spex: [{ id: "s1", title: "Nobel", year: 1975, revival: true }],
        editor: true,
        keep: { q: "kören", spex: undefined },
      })
    );
    expect(screen.getByLabelText("category")).toHaveValue("c1");
    expect(screen.getAllByRole("link").length).toBeGreaterThan(0);
    expect(document.querySelector("input[type=hidden][name=q]")).toHaveValue("kören");
  });

  it("filter without anything chosen", async () => {
    render(await AlbumFilters({ path: "/albums", search: {}, categories: [], years: [], kinds: [] }));
    expect(screen.queryByLabelText("spex")).not.toBeInTheDocument();
  });

  it("pick a kind of album as a chip, keeping the rest of the filter", async () => {
    render(
      (await KindChips({
        kinds: [
          { id: "k1", nameSv: "Fest", nameEn: "Party", albumCount: 1 },
          { id: "k2", nameSv: "Tom", nameEn: "Empty", albumCount: 0 },
          { id: "k3", nameSv: "Föreställning", nameEn: "Show", albumCount: 4 },
        ],
        search: { decade: "1980", kind: "k3", page: "2" },
      })) as React.ReactElement
    );
    expect(screen.getByRole("link", { name: "Fest" })).toHaveAttribute("href", "/albums?decade=1980&kind=k1");
    expect(screen.getByRole("link", { name: "allKinds" })).toHaveAttribute("href", "/albums?decade=1980");
    expect(screen.getByRole("link", { name: "Föreställning" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByText("Tom")).not.toBeInTheDocument();
    expect(
      await KindChips({ kinds: [{ id: "k1", nameSv: "Fest", nameEn: "Party", albumCount: 1 }], search: {} })
    ).toBeNull();
  });

  it("page", async () => {
    const { container } = render(<>{await Pager({ page: 0, pages: 1, hrefOf: (page) => `?page=${page}` })}</>);

    expect(container).toBeEmptyDOMElement();
    render((await Pager({ page: 1, pages: 3, hrefOf: (page) => `?page=${page}` })) as React.ReactElement);
    expect(screen.getByText(`pageOf:${JSON.stringify({ page: 2, pages: 3 })}`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "firstPage" })).toHaveAttribute("href", "?page=0");
    expect(screen.getByRole("button", { name: "previousPage" })).toHaveAttribute("href", "?page=0");
    expect(screen.getByRole("button", { name: "nextPage" })).toHaveAttribute("href", "?page=2");
    expect(screen.getByRole("button", { name: "lastPage" })).toHaveAttribute("href", "?page=2");
    cleanup();
    render((await Pager({ page: 2, pages: 3, hrefOf: (page) => `?page=${page}` })) as React.ReactElement);
    expect(screen.getByRole("button", { name: "nextPage" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "lastPage" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "previousPage" })).toHaveAttribute("href", "?page=1");
  });

  it("point long videos to Spexflix", async () => {
    vi.stubEnv("SPEXFLIX_WEB_URL", "https://spexflix.example.org/");
    render(await SpexflixHint({ maxMinutes: 10 }));
    expect(screen.getByRole("link", { name: "Spexflix" })).toHaveAttribute("href", "https://spexflix.example.org");
  });

  it("load Umami only when it is configured", async () => {
    expect(await Umami()).toBeNull();
    vi.stubEnv("UMAMI_URL", "http://umami");
    vi.stubEnv("UMAMI_WEBSITE_ID", "w1");
    render((await Umami()) as React.ReactElement);
    expect(document.querySelector("script[data-src='/stats/script.js']")).not.toBeNull();
  });
});
