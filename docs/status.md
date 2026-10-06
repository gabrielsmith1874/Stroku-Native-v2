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
  SetupHttp. 73 unit tests.
- Localization: six languages imported from the old app (`design/i18n`),
  `kitTr`/`kitTrFormat`/`kitTrOption`.
- Gate: `npm run verify` green (gen check, format, lint, build with bslint,
  unit tests, 31 stories with goldens). `npm run device:check` green on the
  TV (`board-focus-moves`, 7 expectations).

## Open work

Parity, in this order (details in `docs/parity.md`; tick its checklist as
items land with a story, goldens, and a device scenario where they touch
keys or playback):

1. Verify on the TV: series, streams, and real playback with the owner's
   add-ons (seek, menus, subtitles, audio, speed, next episode, progress).
   Scenario `open-series-and-streams` exists; playback has no scripted
   check yet.
2. Device-check the phone setup server (POST from a phone to
   http://<roku-ip>:8324) and keyboard entry with the Roku mobile app
   (literal keys).
3. Parity checklist is complete in the emulator. Remaining: device runs of
   every scenario on the current build, accents in the five translations
   (Inter has the glyphs; the old strings dropped them), and playback with
   the owner's add-ons.

Other:
- Claude Code hooks: block edits to `gen/`, `out/`, goldens; run
  `verify --fast` on stop.

## Not verified

- Since d891d7c, emulator only: HD shape set (D22), translations, the
  audit fixes in 74def02 (stale lookups, Back during subtitle lookup, *
  over pushed screens, rail repeat guard, Replay/Rewind scrub). Next device
  run needs a sideload of the current `out/`.
- `device:check` is green on the Hisense TV (1080p UI) for build d891d7c:
  shell focus, Back and exit, series and streams, player overlay keys, the
  Discover filter menu, and quick actions plus the Settings scale slider.
  Not covered by a scenario yet: the language switch, Library and Calendar
  signed in, Search.
- 720p (HD UI) is not verified on hardware. D22 adds an HD shape set; a
  check needs a Roku player with Display type set to 720p, since the
  emulator cannot show Roku's FHD-to-HD scaling.
- `player-overlay-keys` streams Apple's public HLS sample, so it needs the TV
  to reach devstreaming-cdn.apple.com.
- Five translations lack accents (inherited from the old app's strings).
- On device: generated 9-patch shapes and Inter fonts look right to the
  owner ("looks stunning"); animation smoothness on low-end Rokus, HD (720p)
  scaling (see above), and memory with many shelves are not measured.
- Shelf cards are created lazily but never recycled.
- `ROKU_PASS` is not set in the agent environment, so device:check runs with
  `--no-install` after the owner sideloads.

## Last session

2026-10-06: slices E to G committed (Library, Calendar, link flow; player
key fixes found on the TV; Discover, Search, deep link; Settings, quick
actions, Support). Parity checklist complete in the emulator. Tooling:
build stamp check in device.mjs, console history ignored before launch,
lint `id-shadowed`, wider shot settle window.
