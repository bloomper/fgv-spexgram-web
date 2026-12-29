import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type AlbumToPublish, BulkPublish } from "@/components/manage/bulk-publish.client";
import { dialogs as makeDialogs } from "./fixtures";

const mocks = vi.hoisted(() => ({
  router: { refresh: vi.fn(), push: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
  actions: { publishAlbumsAction: vi.fn() },
  track: vi.fn(),
  dialogs: undefined as unknown as ReturnType<typeof makeDialogs>,
}));

vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));
vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("@bloomper/fgv-web-ui/shell/track", () => ({ track: mocks.track }));
vi.mock("@/app/(app)/manage/actions.server", () => mocks.actions);
vi.mock("@bloomper/fgv-web-ui/shell/dialogs", () => ({ useDialogs: () => mocks.dialogs }));

const kind = { nameSv: "Föreställning", nameEn: "Show" };
const albums: AlbumToPublish[] = [
  { id: "a1", title: "Nobel 1975", dateFrom: "1975-02-14", kind, items: 12, held: 0, public: 0 },
  { id: "a2", title: "Rephelg 1975", dateFrom: null, kind, items: 3, held: 2, public: 1 },
  { id: "a3", title: "Valborg 1976", dateFrom: null, kind, items: 0, held: 0, public: 0 },
];
const select = (label: string) =>
  userEvent.click(screen.getByRole("checkbox", { name: `select:${JSON.stringify({ label })}` }));

describe("BulkPublish", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dialogs = makeDialogs();
    mocks.actions.publishAlbumsAction.mockResolvedValue({ ok: true, data: { albums: 2, items: 15 } });
  });

  it("says when no album waits", () => {
    render(<BulkPublish albums={[]} />);
    expect(screen.getByText("none")).toBeInTheDocument();
  });

  it("lists the albums with their unpublished items and what waits for its own review", () => {
    render(<BulkPublish albums={albums} />);
    expect(screen.getByRole("link", { name: "Nobel 1975" })).toHaveAttribute("href", "/manage/albums/a1");
    expect(screen.getByText(`items:${JSON.stringify({ count: 12 })}`)).toBeInTheDocument();
    expect(screen.getByText(`held:${JSON.stringify({ count: 2 })}`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /publishSelected/ })).toBeDisabled();
  });

  it("publishes the selected albums for members after a confirmation", async () => {
    render(<BulkPublish albums={albums} />);
    await select("Nobel 1975");
    await select("Rephelg 1975");
    await userEvent.click(screen.getByRole("button", { name: `publishSelected:${JSON.stringify({ count: 2 })}` }));

    await waitFor(() => expect(mocks.actions.publishAlbumsAction).toHaveBeenCalledWith(["a1", "a2"], "MEMBERS"));
    expect(mocks.dialogs.confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        title: `confirmSelected:${JSON.stringify({ count: 2, visibility: "MEMBERS" })}`,
        description: expect.stringContaining(`confirmHeld:${JSON.stringify({ count: 2 })}`),
        destructive: false,
      })
    );
    expect(mocks.dialogs.confirm.mock.calls[0][0].description).toContain(
      `confirmMembers:${JSON.stringify({ count: 15 })}`
    );
    // Marked public, they are for visitors also in an album for members
    expect(mocks.dialogs.confirm.mock.calls[0][0].description).toContain(
      `confirmStillPublic:${JSON.stringify({ count: 1 })}`
    );
    expect(mocks.toast.success).toHaveBeenCalledWith(`published:${JSON.stringify({ albums: 2, items: 15 })}`);
    expect(mocks.track).toHaveBeenCalledWith("albums-publish", { visibility: "MEMBERS", count: 2, items: 15 });
    await waitFor(() => expect(mocks.router.refresh).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: `publishSelected:${JSON.stringify({ count: 0 })}` })).toBeDisabled();
  });

  it("publishes every album publicly, telling how many items visitors will see, and asks first", async () => {
    render(<BulkPublish albums={albums} />);
    await userEvent.click(screen.getByRole("radio", { name: /PUBLIC/ }));

    mocks.dialogs.confirm.mockResolvedValueOnce(false);
    await userEvent.click(screen.getByRole("button", { name: `publishAll:${JSON.stringify({ count: 3 })}` }));
    expect(mocks.actions.publishAlbumsAction).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: `publishAll:${JSON.stringify({ count: 3 })}` }));
    await waitFor(() => expect(mocks.actions.publishAlbumsAction).toHaveBeenCalledWith(null, "PUBLIC"));
    expect(mocks.dialogs.confirm).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: `confirmAll:${JSON.stringify({ count: 3, visibility: "PUBLIC" })}`,
        description: expect.stringContaining(`confirmPublic:${JSON.stringify({ count: 16 })}`),
        destructive: true,
      })
    );
  });

  it("selects all and tells when publishing fails", async () => {
    mocks.actions.publishAlbumsAction.mockResolvedValueOnce({ ok: false, message: "Fel" });
    render(<BulkPublish albums={albums} />);
    await userEvent.click(screen.getByRole("checkbox", { name: "selectAll" }));
    await userEvent.click(screen.getByRole("button", { name: `publishSelected:${JSON.stringify({ count: 3 })}` }));

    await waitFor(() => expect(mocks.actions.publishAlbumsAction).toHaveBeenCalledWith(["a1", "a2", "a3"], "MEMBERS"));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith("Fel"));
    expect(mocks.router.refresh).not.toHaveBeenCalled();
  });
});
