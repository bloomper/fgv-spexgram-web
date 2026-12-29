<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read
the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next`
package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at
`node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted
change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Spexgram Web — project notes

Next.js 16 App Router + React 19 frontend for Spexgram, FGV's archive of photos and short videos in albums. It is backed
by `fgv-spexgram-server`'s GraphQL API (which answers without a token too, with what is public) and its plain HTTP
endpoints for tus uploads and albums as zips; the files themselves come from the media server (nginx,
`spexgram-media`, in front of Immich) through signed addresses. Stack and setup: `README.md`. Product spec:
`fgv-spexgram-spec`. The scaffolding comes from `fgv-spexflix-web` (and through it `fgv-spexify-web` and
`fgv-revival-web`); keep them alike.

## Commands

- `npm run dev` (port 3004) / `build` / `start`
- `npm run lint`, `npm run typecheck` (covers `src/**` only)
- `npm run test` (Vitest), `npm run test:e2e` (Playwright on ports 3104/4104, `e2e/mock-backend.mjs` stands in for the server, the media
  server and Keycloak)
- `npm run gql-codegen` — regenerate `src/gql/` from the sibling `../fgv-spexgram-server` checkout. Commit the result.

**Don't run `npm run format`**: `.prettierrc` uses 2 spaces and the code base 4.

## Conventions

- `"use client"` ⇔ `*.client.ts(x)`; `import "server-only"` and `"use server"` ⇔ `*.server.ts`. Exceptions:
  `src/auth.ts` and Next.js reserved file names.
- Cache Components is on. `(app)/layout.tsx` keeps `export const instant = false`. The root layout's metadata stays
  static; pages set their own titles, robots and Open Graph tags (`src/lib/gram/metadata.server.ts`).
- Cache Components keeps visited pages alive, so a client component that copies a server prop into state uses
  `useServerState` (`@bloomper/fgv-web-ui/hooks/use-server-state`), never `useState(prop)`. Never revalidate or refresh a page
  that may be playing a video: each render signs new media addresses and the video starts over.
- Locale is a cookie (`sv` default); messages in `messages/{sv,en}.json`. The theme is dark by default. Swedish says
  "film/filmer" for videos, never "video", and "bild/bilder" for photos ("bilder och filmer" for items).
- Auth: Better Auth + Keycloak, stateless. `getSessionContext()` in `src/utils/auth.server.ts` is the single entry
  point; roles come from `resource_access["fgv-spexgram"].roles`: `USER` (access), `EDITOR`, `ADMIN`. The tokens stay
  on the server: `disabledPaths` in `src/auth.ts` turns off Better Auth's `/get-access-token`, `/refresh-token` and
  `/account-info` routes (they answer 404); `auth.api.getAccessToken` on the server is not affected.
- GraphQL calls carry `X-Client-IP` (`src/lib/http/client-ip.ts`: Cloudflare's `cf-connecting-ip`, else the proxy's
  `X-Forwarded-For`), which the server uses only to limit visitors' reports per address.
- Only `NEXT_PUBLIC_TURNSTILE_SITE_KEY` has the prefix (the deploy repo names it so), and it too is read on the server
  at request time (`getViewer()`) and passed as a prop, never inlined at build time.
- **The Content Security Policy is set in `src/proxy.ts`** (`src/utils/csp.ts`), not `next.config.ts`, because it
  names the media hostname (`MEDIA_ORIGIN`). It also allows Turnstile's script and frame
  (`https://challenges.cloudflare.com`) and any https image (the map's OpenStreetMap tiles).

## The public side

Login is **not** required at the root. The `(app)` layout works with and without a session: visitors get _Logga in_
(`LoginButton`, back to the page they were on through `/api/auth/login?returnTo=`), members their menu, and the sidebar
shows only the pages each role opens (visitors: home, albums, search; a members' page typed in shows `LoginPrompt`
with `kind="page"`). Nothing a visitor sees calls Keycloak: without a session cookie Better Auth does not
reach it, and GraphQL is called without a token.

- **Who is looking**: `getViewer()` (`src/lib/gram/viewer.server.ts`) says `loggedIn`, `member` (has `USER`), `editor`,
  `admin`, and how a report is made. Someone logged in without `USER` is a visitor to the server: they see the public
  side with a notice from the layout (`NoAccess.notice`), never a redirect to `/no-access`.
- **Not found and not allowed look the same** to visitors. `album(id)`, `item(id)` and `spexAlbums` return null/empty
  for both; the pages then render `LoginPrompt` (`src/components/login-prompt.client.tsx`) for visitors (with
  `noAccess` for someone logged in without `USER`) and `notFound()` for members.
- **Members' pages** (map, smart search, contributions, suggestions, own reports) are guarded with
  `withPolicyPage(Policies.app.requireAccess, …)`; `manage/*` with `Policies.editor.requireEditor` and `admin/*` with
  `Policies.admin.requireAdmin`. `withPolicyPage` returns the login prompt for visitors, the no-access prompt for
  someone without `USER`, and the forbidden page for a member who lacks the role.
- **Indexing**: the root metadata is static; pages showing something public set `robots: index` and Open Graph tags
  with the preview address as image (`publicMetadata`), everything else `noindex` without Open Graph
  (`privateMetadata`). `src/app/robots.ts` keeps crawlers out of `/manage`, `/admin`, `/api` and the members' pages.
  Every page a visitor reaches has a meta description, from the messages in both languages or from what is public of
  the album or item, cut to 155 characters at a word (`src/utils/meta.ts`); never from a members' album.
- **Stable addresses**: `/albums/<id>`, `/items/<id>`, `/spex/<spexId>` (an original's id lists its revivals too).
  An item's page shows its album only when the viewer may see it (`Item.album` is null otherwise), so a public item in
  a members' album is shown to visitors on its own.

## Shared FGV UI

The theme, the shadcn components and the application shell come from `@bloomper/fgv-web-ui` (repo
`bloomper/fgv-web-ui`, published to GitHub Packages), shared by all eight FGV web applications:

- `@bloomper/fgv-web-ui/ui/<name>` for every shadcn component (`button`, `sidebar`, `dialog`, …). Don't add a local
  copy with `shadcn add`: the shell and the application must share one `SidebarProvider`, and a change that belongs in
  every application goes into the package.
- `shell/*`: `SiteHeader` (wrapped in `src/components/site-header.client.tsx` with Spexgram's own controls),
  `AppSwitcher`, `resolveApplications`, `SidebarBrand`, `NavMain`, `NavSecondary`, the toggles, `DataEmpty`, the
  status pages and the logos.
- **Pages** are a `Page` (`variant="content"` for articles and records, the default for lists and forms) with a
  `PageHeader` first (`title`, `description`, `actions`, `eyebrow`, `badges`), both from `shell/page-header`; a page's
  `loading.tsx` uses the same `Page`.
- **Confirmations** always ask in an alert dialog: `ConfirmButton` (`shell/confirm-button`), or
  `useDialogs().confirm` / `prompt` / `choose` (`shell/dialogs`, `DialogsProvider` in the `(app)` layout) inside a
  handler. Never `window.confirm` or `window.prompt`.
- `src/app/globals.css` imports `tailwindcss` and the package's `styles.css`, then only what is Spexgram's own. The brand
  colour on the page background (links, labels, active icons) is `text-link`; `primary` is for fills.
- The favicons in `src/app/` (`icon.svg`, `favicon.ico`, `apple-icon.png`) are Spexgram's switcher icon on the brand
  blue, generated in the package (`scripts/app-icons.mjs`).
- The shell's texts live in the package under `FgvUi`; `withFgvMessages` adds them wherever messages are loaded
  (`src/i18n/request.ts`, `src/app/layout.tsx`, `changeLocale` in `src/app/provider.client.tsx`), and
  `FgvShellProvider` there hands the shell `changeLocale` and Umami's `track`.
- What every application does alike is the package's too, never a local copy: `AppProvider` (wrapped in
  `src/app/provider.client.tsx`), `NavUser`, `LogoutButton`, the About, Support and error pages, `FormValidation`,
  `DatePicker`, `FileInput`, `SubmitButton`, `PeriodFilter`, `ChangeLog` (bound to this application's log in
  `src/components/audit/change-log.tsx`), `RunJobButton`, and in `server/` Umami, Gravatar and the login-error
  route. The package's README lists them. Roles, sessions and the GraphQL client are the application's own.
- Installing needs a token, even locally: `.npmrc` reads `NODE_AUTH_TOKEN` (a token with `read:packages`). CI uses
  `GITHUB_TOKEN`, and the image build gets it as the `npm_token` build secret.
- Vitest inlines the package (`server.deps.inline`) so the mocks in the setup file reach it.

## How Spexgram works in the web

- **Media**: `Item.media` holds signed addresses on the media server (thumbnail ~250 px, preview ~1440 px, both with a
  photo's edits; video; original, as uploaded, only when `limits.canDownloadOriginals`), valid at least four hours. Never `next/image`. `ItemImage`
  (`src/components/gram/item-image.client.tsx`) shows placeholders for `PROCESSING` and `FAILED` items and when an image
  cannot load (e.g. Immich is down); a `PROCESSING` item with a thumbhash (Immich has made its thumbnail, e.g. a video
  waiting to be transcoded) shows the thumbnail marked _Bearbetas_ / _Kodas om_, where `thumbhash` is passed. Text alternatives come from `altText()` (`src/utils/gram.ts`): the caption, else the
  album's title and the date.
- **Renewal**: `Gallery` asks `renewItemsAction` for new addresses (in chunks of 200, through `itemMedia(ids)`, which
  returns what the viewer may see; `publicItems` is for other applications and answers as for a visitor) when the page is looked at again or the viewer opens and an address runs out within
  15 minutes; `ItemView` renews once when its photo or video fails to load. Neither renders the page again.
- **The grid** (`Gallery`, `src/components/gram/gallery.client.tsx`) is react-photo-album's justified `RowsPhotoAlbum`;
  an album loads 60 items per page as the viewer scrolls (`albumItemsAction`, IntersectionObserver). Contributions
  waiting for review are marked on the owner's view.
- **Photos, the start page** (`Timeline`, `src/components/gram/timeline.client.tsx`): every item the viewer may see
  across albums, newest first. `timeline` gives the months with their counts; each month is a section with a sticky
  header that takes its estimated height (`estimateHeight`) until it comes near the screen and loads its items
  (`timelineItemsAction`, 200 a page), then days with sticky headers and a justified grid. The scrubber at the side
  jumps to a year and month. Thumbnails show Immich's thumbhash (`thumbhashUrl`, `src/utils/timeline.ts`) until they
  load. `/favourites` is the same timeline with `favourites`. **Memories** (`Memories`) above it: _this day_ a card a
  year, and `premiereAlbums`; a card opens the viewer as a slideshow.
- **Selecting** in the timeline: a check mark on hover, a long press on touch, a tap once something is selected,
  shift-click for a range, dragging over check marks; a day's header selects the day. `SelectionBar` downloads
  (previews, or originals where allowed), marks favourites (`favouriteAction`), and for editors moves, makes a new
  album, sets the visibility (public confirmed with the count) or the day (`takenDate`), or trashes.
- **Explore** (`/explore`): suggested searches (`Explore.suggestions` in the messages; by content for members), the
  spex as poster tiles (one per original), decades, kinds, categories, places (`places`) and recent albums. `/albums`
  has the kinds as chips (`KindChips`, from `albumKinds`, never hardcoded) and filters by decade and place too.
- **The viewer** (`ItemViewer`, `src/components/gram/viewer.client.tsx`) is yet-another-react-lightbox with zoom,
  slideshow, full screen, captions, a counter and video (a plain `<video>` on Immich's browser version). Its toolbar
  downloads the preview (`downloadFile` fetches it through CORS and saves it under `downloadName()`), the original when
  allowed, reports (closes the lightbox and opens `ReportDialog`) and opens the item's page. Members mark the item as a favourite there, and the info panel (`InfoPanel`) shows the date,
  album, spex, caption, photographer, the place on one OpenStreetMap tile for members, and the uploader and file for
  editors.
- **Reports**: `ReportDialog` asks for a reason and a message; visitors also give an email address and pass Cloudflare
  Turnstile (`Turnstile`, explicit rendering, the token goes to `reportCreate`, which the server verifies).
- **Uploads** (`src/components/upload/uploads.client.tsx`): `UploadsProvider` in the layout holds every upload, so they
  keep running while the user goes to other pages; the header's `UploadIndicator` shows them all, `UploadList` an
  album's. Two files at a time go through tus (`/api/uploads/[[...path]]`, metadata `filename` and `lastModified`), each
  then to `addUploadsAction`: `itemsAdd` for editors on `/manage/albums/[id]`, `contributionsAdd` for members on
  `/albums/[id]/contribute`. The result per file is CREATED, DUPLICATE (with a link to the existing item and the album's title when
  the uploader may see them, else only "already in the archive") or REJECTED (Immich's message). Files over `limits.maxUploadBytes` are refused before they are sent;
  `SpexflixHint` points long videos to Spexflix. With mode `replace` a file replaces an item's (`replaceFileAction`), from
  the item's editor; the item is `PROCESSING` again until Immich has made its thumbnails. Only the album's own page is refreshed when an upload lands, and
  `Gallery` merges the new render into what it shows (`mergeShown`): items keep their addresses while they last and the
  viewer stays on its item, so a video playing there goes on.
- **Editing** (`/manage/albums/[id]`, 200 items a page with `?page=`; `?item=` opens an item, also one on another page):
  drop zone, `ItemsManager` (check boxes; caption, photographer, visibility, move,
  trash for the selection; an item's fields, position, _make cover_ and _Ersätt filen_ in `ItemEditor`, and for a photo _Vrid och
  beskär_: `PhotoEditor`, `src/components/manage/photo-editor.client.tsx`), `VisibilityControl` (the
  confirmation says how many items visitors will see: `publicAfter()`; _Medverkande_ (`PARTICIPANTS`, albums about a
  spex only: `ALBUM_VISIBILITIES`, while items use `VISIBILITIES`) shows the album only to members the server finds
  active in one of its spex in Spexregister, and to editors; in the mock backend nobody was), `AlbumForm` with the shared `SpexPicker`, the
  trash and `RecordHistory`. Making items public in bulk is confirmed with their count. _Slå ihop…_ in the header (and
  the section above the trash) merges other albums into it (`MergeAlbums`): those about the same spex are suggested,
  any other is found through `search` (the server merges albums of any spex); suggestions and trashed albums are not
  offered.
- **A wider audience**: only an album says that its items are for participants, so the server refuses (`WIDER_AUDIENCE`)
  to move or merge them into an album more people see, to publish the album for more people and to add a spex to it.
  `useWiderAudience()` asks the editor in the server's words and sends the change again with `widerAudience`; every
  move, merge and `AlbumForm` goes through it, while `VisibilityControl` says it in its own confirmation. An unpublished
  album that was for participants, or got their photos, is `participantsOnly`: the same applies to it, and _Publish_
  does not list it. A new album of a selection (`albumFromItems`) is for participants when some of the photos were.
- **Who sees what is made public** is always told truly: items marked public show to visitors also in an album for
  members (`confirmStillPublic`), not in an unpublished one or one for participants (`publicNow()`); leaving participants
  for members, they become members' items.
- **Photo edits** (`PhotoEditor`): turn a quarter left or right, mirror, and a crop frame (free, square, 4:3, 3:2,
  16:9, landscape or portrait as the photo is shown) dragged, resized by its handles or moved with the arrow keys
  (Shift resizes). It shows `itemPhotoEdit`'s `sourceUrl`, the preview without edits, turned and mirrored with CSS
  (rotate, then mirror, as Immich does); the geometry is `src/utils/photo-edit.ts`, the same as the server's
  `PhotoEdit`: clockwise, mirrored after turning, the crop in fractions of what the editor sees. Immich keeps the edits
  and the original as uploaded and makes the thumbnails in a while: the item says `editPending` meanwhile and then gets
  new addresses (`<asset>.<revision>`), which `mergeShown` takes over those already shown (`sameFile`). Originals and
  zips stay as uploaded; videos are not edited.
- **Review** (`/manage/contributions`): contributions per album (accept, accept and edit, reject with an optional message, `useRejection`), with
  the photographer (the contributor's name by default) shown and editable, and album suggestions (rejecting one puts
  its album in the trash; publishing its album in another way accepts it).
- **Open reports win over bulk changes**: `albumSetVisibility` and `itemsUpdate` leave items an open _I am in it_
  report hides as they are and answer how many they `skipped`; the editor is told in a toast. **Reports** (`/manage/reports`): remove, corrected or keep, with a message to the reporter.
  **Unsorted** (`/manage/unsorted`): grouped by day; move the selection to an album or a new one
  (`albumFromItemsAction`). **Trash**: restore; admins delete for good, an album with or without its items.
- **Publish** (`/manage/publish`, in the sidebar and from `/manage/albums`): the unpublished albums waiting, e.g.
  after an import (`albumsToPublish`; members' suggestions are reviewed as suggestions and not listed), the selected
  ones or all published for members or the public with their unpublished items (`albumsPublish`). Contributions waiting
  for review and items an open report hides are left to their own review and shown as held; public is confirmed with
  the count visitors will see.
- **Admin**: settings (start page texts for members and visitors, contact address, limits, originals for members,
  positions), album kinds, Immich status (queues, disk, failed items with a job to run again), maintenance jobs; the
  change log (`/manage/audit`) shows everyone's changes to admins.
- **The map** (`/map`) is Spexregister's Leaflet map with clustering (`src/components/map/`); a marker or a cluster opens
  its items in the viewer.
- **Dialogs**: never `window.confirm`, `window.prompt` or `window.alert`. Use `useDialogs()` (`confirm`, `prompt`,
  `choose`). The e2e fixture `noNativeDialogs` fails any test that opens a native dialog.

## Look

The look is FGV's, the same as Spexregister's, Nyuppsättning's, Spexify's and Spexflix's: `Logo`, `LogoText` and
`LogoHome` from `@bloomper/fgv-web-ui/shell/`, and the colours in `@bloomper/fgv-web-ui/styles.css`. Don't give the
application a logo or colours of its own; the name "Spexgram" is shown as text (the header's title). Its favicons
(`src/app/icon.svg`, `favicon.ico`, `apple-icon.png`) are its switcher icon on the brand blue, from the package.

## Consent and visitor statistics

The cookie banner is c15t (`@bloomper/fgv-web-ui/shell/consent-manager`) in offline mode with only the `necessary`
category. Umami, self-hosted in `fgv-infra-deploy`, is reached server-side at `UMAMI_URL`: `src/app/stats/` serves the
tracker as `/stats/script.js` and forwards `/stats/api/send`. `@bloomper/fgv-web-ui/server/umami` renders nothing unless
`UMAMI_URL` and `UMAMI_WEBSITE_ID` are both set, and drops query strings. Visitors are counted like everyone else.

Custom events go through `track()` (`@bloomper/fgv-web-ui/shell/track`); event data is enum values, counts and booleans only.
Events: `item-download` (`original`), `item-report` (`reason`, `visitor`), `item-upload` and `contribution-upload`
(`outcome`), `contribution-withdraw`, `contribution-review` (`accepted`, `count`), `album-suggest`, `album-create`
(`spex`), `album-visibility` (`visibility`, `items`), `albums-publish`
(`visibility`, `count`, `items`), `item-edit` (`rotated`, `mirrored`, `cropped`), `item-replace`, `items-caption`, `items-credit`,
`items-visibility`, `items-move`, `items-trash` (`count`), `unsorted-sort` (`count`, `created`), `language-change` and `theme-change`.

## Application switcher

`AppSwitcher` and `resolveApplications` from `@bloomper/fgv-web-ui`, as in every FGV application; only the id passed in
`applications.server.ts` (`"spexgram"`) is Spexgram's own. Visitors see the plain title.

## Testing

- E2E specs per area: `public` (visitors), `viewing` (members), `editing`, `contributions` (and reports), `shell`,
  `admin`, `mobile` (360, 390 and 768 px: no sideways scrolling, header and viewer controls in sight) and `language`. The mock backend keeps state per test (reset automatically), filters by
  viewer like the server, implements tus and serves a small PNG as every photo; the `mock` fixture has
  `failNext(operation, classification)`, `process()` (Immich finishes processing, also photos' edits), `fill(albumId, count)` (more items),
  `settings(…)` and `state()`.
- `mockTurnstile(page)` stands in for Turnstile's script; `acceptCookies(page)` dismisses the notice for visitors, who
  never log in; `ids` names the sample albums and items.
- Call `hydrated(page, selector)` before `setInputFiles`. Pages stream: an element can be in the DOM twice for a moment
  (a hidden copy), so prefer role locators, which skip hidden elements, over test ids.
- Buttons that are links (`Button` with `render={<Link/>}`) have the role `button`; plain links (the login links) `link`.
