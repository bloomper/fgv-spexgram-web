import { answerDialog, expect, hydrated, ids, pickDate, test } from "./fixtures";

const photo = (name: string) => ({ name, mimeType: "image/jpeg", buffer: Buffer.from("not really a jpeg") });

test.describe("Editing", () => {
  test("an editor creates an album for a spex", async ({ page, loginAs, mock }) => {
    await loginAs("editor");
    await page.goto("/manage/albums");
    await expect(page.getByRole("button", { name: "Nytt album" })).toHaveAttribute("href", "/manage/albums/new");
    await page.goto("/manage/albums/new");

    await page.getByLabel("Sök spex på titel eller år").fill("Statyer");
    await page.getByRole("button", { name: /Statyerna 1990/ }).click();
    await page.locator("#album-kind").selectOption({ label: "Fest" });
    await pickDate(page, "Datum", "1990-03-10");
    await page.getByLabel("Plats").fill("Chalmers kårhus");
    await page.getByRole("button", { name: "Skapa album" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Statyerna 1990 – fest" })).toBeVisible();
    await expect(page.getByText("Opublicerad").first()).toBeVisible();
    const created = (await mock.state()).albums.at(-1);

    expect(created).toMatchObject({
      title: "Statyerna 1990 – fest",
      visibility: "UNPUBLISHED",
      dateFrom: "1990-03-10",
    });
  });

  test("an editor uploads many files and is told what became of each", async ({ page, loginAs, mock }) => {
    await loginAs("editor");
    await page.goto(`/manage/albums/${ids.rehearsals}`);
    await hydrated(page, "input[type=file]");
    await page
      .locator("input[type=file]")
      .filter({ visible: true })
      .setInputFiles([
        photo("ny-bild.jpg"),
        photo("dubblett.jpg"),
        { name: "anteckning.txt", mimeType: "text/plain", buffer: Buffer.from("x") },
      ]);

    const uploads = page
      .getByRole("region", { name: "Uppladdningar" })
      .or(page.locator("section[aria-labelledby=upload-list]"));
    const row = (name: string) => uploads.getByTestId("upload-row").filter({ hasText: name });

    await expect(row("ny-bild.jpg")).toContainText("Tillagd, bearbetas");
    await expect(row("dubblett.jpg")).toContainText("Finns redan, i Nobel 1975 – premiären.");
    await expect(row("dubblett.jpg").getByRole("link", { name: "Visa" })).toHaveAttribute(
      "href",
      `/items/${ids.publicItem}`
    );
    await expect(row("anteckning.txt")).toContainText("Togs inte emot: Filtypen stöds inte");
    await expect(page.getByText("Spexflix").first()).toBeVisible();

    const state = await mock.state();

    expect(
      state.items.filter((item) => item.albumId === ids.rehearsals && item.originalFileName === "ny-bild.jpg")
    ).toHaveLength(1);
    expect(state.uploads).toBe(0);
    await expect(page.getByTestId("managed-item").filter({ hasText: "ny-bild.jpg" })).toContainText("Bearbetas");
    await mock.process();
    await page.reload();
    await expect(page.getByTestId("managed-item").filter({ hasText: "ny-bild.jpg" })).not.toContainText("Bearbetas");
  });

  test("a large album is edited a page at a time, and an item on another page opens from its link", async ({
    page,
    loginAs,
    mock,
  }) => {
    await loginAs("editor");
    await mock.fill(ids.membersAlbum, 201);
    const last = (await mock.state()).items.find((item) => item.caption === "Fyllnad 201")!;

    await page.goto(`/manage/albums/${ids.membersAlbum}`);
    await expect(page.getByRole("heading", { name: "204 bilder och filmer" })).toBeVisible();
    await expect(page.getByTestId("managed-item")).toHaveCount(200);
    await expect(page.getByText("Sida 1 av 2")).toBeVisible();

    await expect(page.getByRole("button", { name: "Föregående sida" })).toBeDisabled();
    await page.getByRole("button", { name: "Nästa sida" }).click();
    await expect(page).toHaveURL(/\?page=1$/);
    await expect(page.getByTestId("managed-item")).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Nästa sida" })).toBeDisabled();

    await page.goto(`/manage/albums/${ids.membersAlbum}?item=${last.id}`);
    await expect(page.getByText("Sida 1 av 2")).toBeVisible();
    await expect(page.getByRole("dialog").getByLabel("Bildtext")).toHaveValue("Fyllnad 201");

    // A page past the last goes to the last
    await page.goto(`/manage/albums/${ids.membersAlbum}?page=9`);
    await expect(page).toHaveURL(/\?page=1$/);
  });

  test("an editor turns and crops a photo, which gets new addresses once Immich has made its thumbnails", async ({
    page,
    loginAs,
    mock,
  }) => {
    await loginAs("editor");
    await page.goto(`/manage/albums/${ids.publicAlbum}?item=${ids.publicItem}`);
    await page.getByRole("dialog").getByRole("button", { name: "Vrid och beskär" }).click();

    const editor = page.getByRole("dialog", { name: "Redigera bilden" });
    const frame = editor.getByRole("group", { name: /Beskärning/ });

    await expect(frame).toHaveAccessibleName(/100 × 100 %/);
    await editor.getByRole("button", { name: "Vrid åt höger" }).click();
    await editor.getByRole("button", { name: "Kvadrat" }).click();
    // 1600 × 1200 turned stands, 1200 × 1600: a square is all of its width and three quarters of its height
    await expect(frame).toHaveAccessibleName(/100 × 75 %/);
    await frame.focus();
    await page.keyboard.press("ArrowDown");
    await editor.getByRole("button", { name: "Spara" }).click();

    await expect(page.getByText("Sparat. Miniatyrerna görs om")).toBeVisible();
    await expect(page.getByRole("dialog").getByText("Redigeringen sparas")).toBeVisible();

    let edited = (await mock.state()).items.find((item) => item.id === ids.publicItem)!;

    expect(edited.edit!.rotation).toBe(90);
    expect(edited.edit!.mirrored).toBe(false);
    expect(edited.edit!.crop!.height).toBeCloseTo(0.75, 3);
    // The square starts in the middle, an eighth down, and the arrow key moved it a hundredth further
    expect(edited.edit!.crop!.y).toBeCloseTo(0.135, 3);
    expect(edited.editPending).toBe(true);

    await mock.process();
    edited = (await mock.state()).items.find((item) => item.id === ids.publicItem)!;
    expect(edited).toMatchObject({ editPending: false, editRevision: 1, width: 1200, height: 1200 });

    // Opened again, it shows the edits as they were made
    await page.goto(`/manage/albums/${ids.publicAlbum}?item=${ids.publicItem}`);
    await expect(page.getByRole("dialog").getByRole("img").first()).toHaveAttribute("src", /\.1\/thumbnail\//);
    await page.getByRole("dialog").getByRole("button", { name: "Vrid och beskär" }).click();
    await expect(frame).toHaveAccessibleName(/100 × 75 %/);
    await editor.getByRole("button", { name: "Ångra allt" }).click();
    await expect(frame).toHaveAccessibleName(/100 × 100 %/);
    await editor.getByRole("button", { name: "Spara" }).click();
    await expect(page.getByText("Sparat. Miniatyrerna görs om")).toBeVisible();
    expect((await mock.state()).items.find((item) => item.id === ids.publicItem)!.edit).toEqual({
      rotation: 0,
      mirrored: false,
      crop: null,
    });
  });

  test("making an album public is confirmed with how many items visitors will see", async ({ page, loginAs, mock }) => {
    await loginAs("editor");
    await page.goto(`/manage/albums/${ids.membersAlbum}`);

    await expect(
      page.getByText("Bilderna har själva: 0 opublicerade, 2 för medlemmar, 1 publika.").filter({ visible: true })
    ).toBeVisible();
    await page.getByRole("radio", { name: /Publik/ }).check();
    await page.getByRole("button", { name: "Ändra synligheten" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("med 1 bild eller film");
    await page.getByRole("alertdialog").getByRole("button", { name: "Avbryt" }).click();

    await page.getByRole("checkbox", { name: /Sätt också albumets 3 bilder och filmer/ }).check();
    await page.getByRole("button", { name: "Ändra synligheten" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("med 3 bilder och filmer");
    await answerDialog(page, "Ändra synligheten");

    await expect(page.getByText("Synligheten är ändrad")).toBeVisible();
    const state = await mock.state();

    expect(state.albums.find((album) => album.id === ids.membersAlbum)?.visibility).toBe("PUBLIC");
    expect(
      state.items.filter((item) => item.albumId === ids.membersAlbum).every((item) => item.visibility === "PUBLIC")
    ).toBe(true);
  });

  test("an album about a spex can be shown only to those active in it", async ({ page, loginAs, mock }) => {
    await loginAs("editor");
    await page.goto(`/manage/albums/${ids.membersAlbum}`);

    await page.getByRole("radio", { name: /^Medverkande/ }).check();
    await page.getByRole("checkbox", { name: /Sätt också albumets 3 bilder och filmer/ }).check();
    await page.getByRole("button", { name: "Ändra synligheten" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("bara för medlemmar som var med i albumets spex");
    await answerDialog(page, "Ändra synligheten");
    await expect(page.getByText("Synligheten är ändrad")).toBeVisible();

    const state = await mock.state();

    expect(state.albums.find((album) => album.id === ids.membersAlbum)?.visibility).toBe("PARTICIPANTS");
    // The items follow the album; even one marked public is not shown to others
    expect(
      state.items.filter((item) => item.albumId === ids.membersAlbum).every((item) => item.visibility === "MEMBERS")
    ).toBe(true);

    // No member in the mock was active in the spex
    await loginAs("viewer");
    await page.goto(`/albums/${ids.membersAlbum}`);
    await expect(page.getByText("Sidan finns inte", { exact: true })).toBeVisible();
  });

  test("an editor captions, makes public and trashes items in bulk", async ({ page, loginAs, mock }) => {
    await loginAs("editor");
    await page.goto(`/manage/albums/${ids.membersAlbum}`);
    await page.getByLabel("Markera Sittningen börjar").check();
    await page.getByLabel("Markera Talet").check();
    await page.getByRole("toolbar").getByRole("button", { name: "Bildtext" }).click();
    await page.getByRole("dialog").getByLabel("Bildtext").fill("Sittningen i kårhuset");
    await answerDialog(page, "Bekräfta");
    await expect
      .poll(async () => (await mock.state()).items.filter((item) => item.caption === "Sittningen i kårhuset").length)
      .toBe(2);
    await expect(page.getByLabel("Markera Sittningen i kårhuset").first()).not.toBeChecked();

    await page.getByLabel("Markera Gruppbild på trappan").check();
    await page.getByRole("toolbar").getByRole("button", { name: "Synlighet" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Medlemmar" }).click();
    await expect
      .poll(async () => (await mock.state()).items.find((item) => item.id === ids.publicItemInMembersAlbum)?.visibility)
      .toBe("MEMBERS");
    await expect(page.getByLabel("Markera Gruppbild på trappan")).not.toBeChecked();

    await page.getByLabel("Markera Gruppbild på trappan").check();
    await page.getByRole("toolbar").getByRole("button", { name: "Papperskorgen" }).click();
    await answerDialog(page, "Papperskorgen");
    await expect(page.getByText("Lagda i papperskorgen")).toBeVisible();
    expect(
      (await mock.state()).items.find((item) => item.id === ids.publicItemInMembersAlbum)?.trashedAt
    ).not.toBeNull();

    await page.goto("/manage/trash");
    await page.getByRole("button", { name: "Återställ" }).first().click();
    await expect(page.getByText("Återställd")).toBeVisible();
  });

  test("an editor sorts unsorted items into a new album", async ({ page, loginAs, mock }) => {
    await loginAs("editor");
    await page.goto("/manage/unsorted");
    await page.getByRole("checkbox", { name: "30 oktober 2026 (2)" }).check();
    await page.getByRole("button", { name: "Nytt album" }).click();
    await page.getByRole("dialog").getByLabel("Albumets titel").fill("Gamla scanningar");
    await answerDialog(page, "Bekräfta");

    await expect(page.getByRole("heading", { level: 1, name: "Gamla scanningar" })).toBeVisible();
    const album = (await mock.state()).albums.find((candidate) => candidate.title === "Gamla scanningar");

    expect((await mock.state()).items.filter((item) => item.albumId === album?.id)).toHaveLength(2);
  });

  test("merging is offered in the page header, also for an album no other album shares a spex with", async ({
    page,
    loginAs,
  }) => {
    await loginAs("editor");
    // The unpublished album is the only one about its spex
    await page.goto(`/manage/albums/${ids.unpublishedAlbum}`);
    await page.getByRole("button", { name: "Slå ihop…" }).click();

    const dialog = page.getByRole("dialog");

    await expect(dialog.getByText("Inga andra album handlar om samma spex.", { exact: false })).toBeVisible();
    await dialog.getByLabel("Sök album").fill("sittning");
    await dialog.getByRole("checkbox", { name: /Sittning efter premiären/ }).click();
    await expect(dialog.getByText("Ett album med 3 bilder och filmer slås ihop med det här.")).toBeVisible();
    // A chosen album stays in the list when the search changes
    await dialog.getByLabel("Sök album").fill("ingenting");
    await expect(dialog.getByText("Inga album matchar.")).toBeVisible();
    await expect(dialog.getByRole("checkbox", { name: /Sittning efter premiären/ })).toBeChecked();
    await expect(dialog.getByRole("button", { name: "Slå ihop med ett album" })).toBeEnabled();
  });

  test("photos leave an album for participants for one more people see only when the editor confirms it", async ({
    page,
    loginAs,
    mock,
  }) => {
    const inMembersAlbum = async () => (await mock.state()).items.filter((item) => item.albumId === ids.membersAlbum);

    await loginAs("editor");
    await page.goto(`/manage/albums/${ids.rehearsals}`);
    await page.getByRole("radio", { name: /^Medverkande/ }).check();
    await page.getByRole("button", { name: "Ändra synligheten" }).click();
    await answerDialog(page, "Ändra synligheten");
    await expect
      .poll(async () => (await mock.state()).albums.find((album) => album.id === ids.rehearsals)?.visibility)
      .toBe("PARTICIPANTS");

    await page.getByRole("checkbox", { name: /^Markera / }).first().check();
    await page.getByRole("toolbar").getByRole("button", { name: "Flytta" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Sittning efter premiären/ })
      .click();

    const question = page.getByRole("alertdialog", { name: "Visa för fler?" });

    await expect(question).toContainText("är bara för de medverkande");
    await question.getByRole("button", { name: "Avbryt" }).click();
    await expect(question).toBeHidden();
    expect(await inMembersAlbum()).toHaveLength(3);

    await page.goto(`/manage/albums/${ids.membersAlbum}`);
    await page.getByRole("button", { name: "Slå ihop…" }).click();
    await page.getByRole("dialog").getByRole("checkbox", { name: /Repetitioner våren 1975/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Slå ihop med ett album" }).click();
    await question.getByRole("button", { name: "Flytta och visa för fler" }).click();
    await expect(page.getByText("3 bilder och filmer flyttades", { exact: false })).toBeVisible();
    expect(await inMembersAlbum()).toHaveLength(6);
  });

  test("an album for participants is still so while unpublished, and visitors never see its public photos", async ({
    page,
    loginAs,
    mock,
  }) => {
    const album = async () => (await mock.state()).albums.find((candidate) => candidate.id === ids.membersAlbum)!;
    const choose = async (name: RegExp) => {
      await page.getByRole("radio", { name }).check();
      await page.getByRole("button", { name: "Ändra synligheten" }).click();
    };
    const question = page.getByRole("alertdialog");

    await loginAs("editor");
    await page.goto(`/manage/albums/${ids.membersAlbum}`);
    await choose(/^Medverkande/);
    await answerDialog(page, "Ändra synligheten");
    await expect.poll(async () => (await album()).visibility).toBe("PARTICIPANTS");
    await expect(page.getByRole("button", { name: "Ändra synligheten" })).toBeDisabled();

    // Another spex would let its participants in
    await page.getByLabel("Lägg till fler spex").fill("Statyer");
    await page.getByRole("button", { name: /Statyerna 1990/ }).click();
    await page.getByRole("button", { name: "Spara", exact: true }).click();
    await expect(question).toContainText("Medverkande i ett annat spex skulle också se det.");
    await question.getByRole("button", { name: "Avbryt" }).click();
    await expect(question).toBeHidden();
    expect((await album()).spexIds).toHaveLength(1);

    await page.reload();
    await choose(/^Opublicerad/);
    await expect(question).toContainText("fortfarande bara för de medverkande");
    await answerDialog(page, "Ändra synligheten");
    await expect(page.getByText("Albumet är opublicerat men bara för de medverkande")).toBeVisible();

    await choose(/^Medlemmar/);
    await expect(question).toContainText("nu blir det synligt för fler");
    await answerDialog(page, "Ändra synligheten");
    await expect.poll(async () => (await album()).visibility).toBe("MEMBERS");
    expect((await mock.state()).items.find((item) => item.id === ids.publicItemInMembersAlbum)?.visibility).toBe(
      "MEMBERS"
    );
  });

  test("an editor replaces an item's file, which is processed again", async ({ page, loginAs, mock }) => {
    const row = (name: string) => page.getByTestId("upload-row").filter({ hasText: name });
    const replaceWith = async (file: { name: string; mimeType: string; buffer: Buffer }) => {
      await page.goto(`/manage/albums/${ids.publicAlbum}?item=${ids.publicItem}`);

      const chooser = page.waitForEvent("filechooser");

      await page.getByRole("dialog").getByRole("button", { name: "Ersätt filen…" }).click();
      await (await chooser).setFiles(file);

      const question = page.getByRole("alertdialog", { name: "Ersätta filen?" });

      await expect(question).toContainText(file.name);
      await question.getByRole("button", { name: "Ersätt", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeHidden();
    };

    await loginAs("editor");
    await replaceWith({ name: "lista.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
    await expect(row("lista.txt")).toContainText("Filen togs inte emot: Filtypen stöds inte");

    await replaceWith(photo("retuscherad.jpg"));
    await expect(row("retuscherad.jpg")).toContainText("Filen är ersatt, bearbetas");
    await expect(page.getByTestId("managed-item").filter({ hasText: "Finalen med hela ensemblen" })).toContainText(
      "Bearbetas"
    );
    expect((await mock.state()).items.find((item) => item.id === ids.publicItem)).toMatchObject({
      originalFileName: "retuscherad.jpg",
      caption: "Finalen med hela ensemblen",
      status: "PROCESSING",
    });
  });

  test("the change log lists the editor's changes", async ({ page, loginAs }) => {
    await loginAs("editor");
    await page.goto(`/manage/albums/${ids.membersAlbum}`);
    await page.getByLabel("Plats").fill("Kårhuset");
    await page.getByRole("button", { name: "Spara" }).click();
    await expect(page.getByText("Albumet är sparat")).toBeVisible();

    await page.goto("/manage/audit");
    await expect(
      page.getByRole("link", { name: "Ändrade albumet Sittning efter premiären", exact: true })
    ).toBeVisible();
  });

  test("an item an open report hides keeps its visibility through a bulk change, and the editor is told", async ({
    page,
    loginAs,
    mock,
  }) => {
    await loginAs("viewer");
    await page.goto(`/items/${ids.publicItemInMembersAlbum}`);
    await page.getByRole("button", { name: "Anmäl" }).click();
    await page.getByRole("dialog").getByLabel("Jag är med på den och vill att den tas bort").check();
    await page.getByRole("dialog").getByRole("button", { name: "Skicka anmälan" }).click();
    await expect(page.getByText(/Anmälan är skickad/)).toBeVisible();

    await loginAs("editor");
    await page.goto(`/manage/albums/${ids.membersAlbum}`);
    await page.getByRole("radio", { name: /Publik/ }).check();
    await page.getByRole("checkbox", { name: /Sätt också albumets/ }).check();
    await page.getByRole("button", { name: "Ändra synligheten" }).click();
    await answerDialog(page, "Ändra synligheten");

    await expect(
      page.getByText("1 bild eller film behöll sin synlighet, eftersom en öppen anmälan döljer dem.")
    ).toBeVisible();
    expect((await mock.state()).items.find((item) => item.id === ids.publicItemInMembersAlbum)?.visibility).toBe(
      "UNPUBLISHED"
    );
  });
});
