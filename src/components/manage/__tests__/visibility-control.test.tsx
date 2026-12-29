import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { VisibilityControl } from "@/components/manage/visibility-control.client";
import { dialogs as makeDialogs } from "./fixtures";

const mocks = vi.hoisted(() => ({
  setAlbumVisibilityAction: vi.fn(),
  dialogs: undefined as unknown as ReturnType<typeof makeDialogs>,
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@bloomper/fgv-web-ui/shell/track", () => ({ track: vi.fn() }));
vi.mock("@/app/(app)/manage/actions.server", () => ({ setAlbumVisibilityAction: mocks.setAlbumVisibilityAction }));
vi.mock("@bloomper/fgv-web-ui/shell/dialogs", () => ({ useDialogs: () => mocks.dialogs }));

const counts = [
  { visibility: "MEMBERS" as const, count: 4 },
  { visibility: "PUBLIC" as const, count: 2 },
];
const stillPublic = `confirmStillPublic:${JSON.stringify({ count: 2 })}`;

/** Chooses a visibility for the album, and gives what the confirmation says. */
const choose = async (
  props: Partial<Parameters<typeof VisibilityControl>[0]>,
  value: "UNPUBLISHED" | "PARTICIPANTS" | "MEMBERS" | "PUBLIC"
) => {
  const { unmount } = render(
    <VisibilityControl
      albumId="a1"
      visibility="UNPUBLISHED"
      counts={counts}
      hasSpex
      {...props}
    />
  );

  await userEvent.click(screen.getByRole("radio", { name: new RegExp(`^${value}`) }));
  await userEvent.click(screen.getByRole("button", { name: "apply" }));
  await waitFor(() => expect(mocks.setAlbumVisibilityAction).toHaveBeenCalled());
  unmount();
  return mocks.dialogs.confirm.mock.calls.at(-1)![0].description!;
};

describe("VisibilityControl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dialogs = makeDialogs();
    mocks.setAlbumVisibilityAction.mockResolvedValue({ ok: true, data: 0 });
  });

  it("tells that items marked public are for visitors also in an album for members", async () => {
    const description = await choose({}, "MEMBERS");

    expect(description).toContain(stillPublic);
    expect(description).not.toContain("confirmWider");
    expect(mocks.setAlbumVisibilityAction).toHaveBeenCalledWith("a1", "MEMBERS", false, false);
  });

  it("confirms that more people see an album for participants, also an unpublished one", async () => {
    const members = await choose({ visibility: "PARTICIPANTS" }, "MEMBERS");

    // Those marked public become members' items, so visitors see none
    expect(members).toContain("confirmWider");
    expect(members).not.toContain("confirmStillPublic");
    expect(mocks.setAlbumVisibilityAction).toHaveBeenLastCalledWith("a1", "MEMBERS", false, true);

    const open = await choose({ participantsOnly: true }, "PUBLIC");

    expect(open).toContain("confirmWider");
    expect(open).toContain(`confirmPublic:${JSON.stringify({ count: 2 })}`);
    expect(mocks.setAlbumVisibilityAction).toHaveBeenLastCalledWith("a1", "PUBLIC", false, true);

    expect(await choose({ participantsOnly: true }, "PARTICIPANTS")).toBe("confirmParticipants");
    expect(mocks.setAlbumVisibilityAction).toHaveBeenLastCalledWith("a1", "PARTICIPANTS", false, false);
    expect(await choose({ visibility: "PARTICIPANTS" }, "UNPUBLISHED")).toContain("confirmStaysForParticipants");
  });
});
