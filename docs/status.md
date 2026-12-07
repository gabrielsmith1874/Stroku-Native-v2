# Status

## Current state

- Kit verified in the emulator and, for focus and keys, on the owner's Roku
  TV (Hisense 43" Roku TV, OS 15.3.4, 10.0.0.241): tokens, generated shapes,
  icons, Inter fonts, brand logo, KScene focus engine + router + modals +
  toasts, primitives, controls (KButton, KChip, KTabs, KSwitch, KListItem,
  KRail, KRailItem, KToast, KDialog, KSpinner), collections (KShelf, KList,
  KGrid, KScrollView), KPosterCard, KFetch.
- Shell (rail with logo and account avatar, tab pages, Back to Board, exit
  dialog) and Board page (fixed preview bound to focus with delayed
  backdrop and meta fetch, eight rows with See All, library badges and
  progress, `*` toggles library).
- Services on m.global: settings, addons (load, verify, install, uninstall,
  collection), account (link pairing, profile, library, toggle, progress,
  disconnect). Registry keys match the old app.
- Series screen (season tabs, watched marks, progress, blur setting),
  stream lookup and picker (parallel add-ons, direct-URL filter, torrent
  count, no-streams state), subtitle lookup, resume dialog, and the player
  (overlay, scrubber, speed/audio/subtitle menus with sync, custom SRT and
  native captions, progress sync, next episode, stop dialog).
- Add-ons tab (Installed / All with built-ins and the api.strem.io
  collection, detail panel, install, share with private-URL protection,
  uninstall, local search, reload), KKeyboard + KInputDialog for text
  entry, and the phone setup server on port 8324 in Main.
- Library tab (signed-out prompt, preview, saved and previously watched
  rows), Calendar tab (upcoming and recent episodes of library series,
  detail panel), and the Stremio link dialog (code, polling, cancel).
- Discover tab (compact preview, Type / Catalog / Genre chips with
  KMenuDialog dropdowns, 7-column grid, search results as rows), rail
  Search (KInputDialog routed by kind: titles, IMDb id, manifest install,
  direct link), and the `contentId` deep link.
- Settings tab (General / Interface / Player, detail panel, KMenuDialog
  choices, live UI scale via KSlider and KScene `uiScale`, language switch
  that rebuilds the shell), subtitle settings dialog, quick actions on an
  unused `*` (KScene `handlesOptions`, D21), and the Support panel with a
  generated QR code (`design/links.json`).
- Pure, unit-tested app libraries: StreamParse, Watched (zlib bitfield),
  Srt, Addons, Library, Catalogs, Series, Player, Calendar, Settings,
  SetupHttp, StreamServer. 85 unit tests.
- Localization: six languages imported from the old app (`design/i18n`),
  `kitTr`/`kitTrFormat`/`kitTrOption`.
- Gate: `npm run verify` green (gen check, format, lint, build with bslint,
  unit tests, 40 stories with goldens). `npm run device:check` green on the
  TV (`board-focus-moves`, 7 expectations).

## Open work

0. Verify the Continue watching row (D25): `npm run verify` (the Settings
   Interface golden gains a Board section; BoardPage goldens change only if
   their fixtures have progress), then
   on the TV with a signed-in account that has a title in progress: the row
   sits first, Down from Watch lands on it, OK resumes, and turning the
   setting off removes it.

Parity, in this order (details in `docs/parity.md`; tick its checklist as
items land with a story, goldens, and a device scenario where they touch
keys or playback):

1. Sideload 1f34336 or later and recheck on the TV what the owner reported
   on 2026-10-07 (D24): subtitle box fits the text, Delay/Style/Size rows in
   the player subtitle menu, scrub tooltip no longer grows, a stream that
   drops mid-episode reconnects instead of leaving (and no longer marks the
   episode watched), Stop is quick and a buffered OK does not restart the
   stream, subtitle track remembered per title, OpenSubtitles installed on
   first launch, Calendar and episode art fall back to the series backdrop,
   Left/Right switch seasons from the episode list, Back from a Board row
   moves to Watch. `addon-playback` should rerun too (its source reports
   `finished` at 0 s on back-to-back runs).
2. Still manual on the TV: subtitles, audio and speed menus, next episode,
   and progress sync with a real release; 720p on a Roku player.

## Not verified

- `device:check` on the Hisense TV (1080p UI), builds 25d5d53 to ba281fb: 12
  of 13 scenarios green every run (shell, Back and exit, series and streams,
  player overlay keys, Discover filters, quick actions and scale slider,
  language switch, signed-in Library and Calendar, Search, phone setup
  server); `addon-playback` is flaky as above. Signed-in scenarios need the
  TV linked to a Stremio account with saved titles, history, and series.
- 720p (HD UI) is not verified on hardware. D22 adds an HD shape set; a
  check needs a Roku player with Display type set to 720p, since the
  emulator cannot show Roku's FHD-to-HD scaling.
- `player-overlay-keys` streams Apple's public HLS sample, so it needs the TV
  to reach devstreaming-cdn.apple.com.
- On device: generated 9-patch shapes and Inter fonts look right to the
  owner ("looks stunning"); animation smoothness on low-end Rokus, HD (720p)
  scaling (see above), and memory with many shelves are not measured.
- Shelf cards are created lazily but never recycled.
- Phone streaming (Stroku Server, D23): the Android app streams a
  public-domain torrent with Range seeks on an emulator; Roku discovery,
  pairing, and playback through a phone are not tested on hardware.
- KImage `fallbackUri` and the lazy library redraw (pages hidden behind the
  player) cannot be shown in brs-engine; both need the TV.
- DTS/TrueHD fallback (D26): untested on a Streambar. Whether a blocked
  track reports `audioFormat` "none", the codec, or fails the stream is not
  confirmed; the player handles all three.
- `ROKU_PASS` is not set in the agent environment, so device:check runs with
  `--no-install` after the owner sideloads.

## Last session

2026-12-07: Continue watching row pinned above the Board catalogs, with a
Settings > Interface > Board switch (D25). Built, formatted and linted in a
Linux cloud session; unit tests, goldens and the TV were not run there (no
brs-engine), so run `npm run verify` and check the Board on the TV.

2026-12-07: DTS/TrueHD fallback for Streambars (D26). Unit tests pass in
brs-node 2.7.3 except the existing `test_rows_carry_values_and_hints`
(Boolean vs roBoolean in that engine). Not checked on hardware; needs a
Streambar or a Roku with audio set to stereo and a DTS release that also
carries an AC3 track, plus a DTS-only release for the message.

2026-10-07: TV feedback fixes (see Open work 1), Style setting, Stroku
Server tested on an emulator and pushed to its own private repo.

2026-10-06: slices E to G committed (Library, Calendar, link flow; player
key fixes found on the TV; Discover, Search, deep link; Settings, quick
actions, Support). Parity checklist complete in the emulator. Tooling:
build stamp check in device.mjs, console history ignored before launch,
lint `id-shadowed`, wider shot settle window.
