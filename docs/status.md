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
- Gate: `npm run verify` (gen check, format, lint, build with bslint, unit
  tests, stories with goldens); see Not verified for its state on this
  branch. `npm run device:check` green on the
  TV (`board-focus-moves`, 7 expectations).

- Memory and load time (D25, branch `fix/memory-and-load-time`): backdrops
  decode at 2/3 (`decodeScale`), shelves and grids release far posters,
  Board rows answer from the KFetch cache first, the preview prefetches
  neighbor backdrops, and a phone stream slower than its bitrate warns first.
- Stream probe (D26): the first 64 KB of an MKV stream are checked before
  playback; HEVC above level 5.1 or a codec `CanDecodeVideo` refuses shows a
  warning with Pick another stream and Play anyway.
- Native 4K first: a blocked 4K file offers Play another 4K version, which
  probes the other 4K links and plays the first this TV decodes (D26). On the
  TV the probe now reads headers (self-test: HEVC Main 10, level 5.1,
  3840x2160); Play converted (1080p) worked on the -Mesc file.
- Real-Debrid 1080p fallback (D27): a flagged Real-Debrid stream offers Play
  converted (1080p), Real-Debrid's H.264 HLS of the same file.
- Player: embedded subtitle tracks (multi-sub releases) are listed and render
  natively; position jumps back without a seek are ignored and corrected, so
  a reconnect resumes where the drop happened; a misreported duration no
  longer turns the real end into a reconnect; the default audio track is not
  re-selected when it already plays.
- Add-on catalogs (D29, branch `feat/addon-catalogs`): signed-in accounts'
  add-ons merge after local ones (read-only on the Add-ons tab), catalog and
  meta add-ons are accepted, add-on catalogs add Board rows and Discover
  types/catalogs/genres, channels open a flat Videos list, `tv` plays live
  (no scrubber, reconnect on stop, no progress). The YouTube row and search
  are gone. Stories: BoardPage__Addons, DiscoverPage__Addons,
  SeriesScreen__Channel, PlayerView__Live, AddonsPage__Account.
- Watched sync (D30): `state.watched` follows stremio-core; damaged items
  are repaired on library load.
- Autoplay (D31): Up next card in the last 10 s, Player setting on by
  default. Story: PlayerUpNext.
- Stream format filter (D32, branch `feat/stream-format-filter`): streams
  whose labels name a format this TV cannot decode are marked and listed
  last (or hidden, per setting); the probe also checks MKV audio. Story:
  StreamsScreen__Unsupported.
- Release 2.0.7 (D33): `rsg_version=1.3`, roAppMemoryMonitor, no
  `InitClientCertificates`. `device:check --release` 13/13 green on the
  Hisense TV (OS 15.3.4). Owner: set minimum firmware 15.1 in the Developer
  Dashboard, confirm the Dev ID, then upload `out/release/Stroku-2.0.7.pkg`.
- Rapid Up on the Board (D34): focus moves read resting rects inside scroll
  containers, so Up pressed mid-scroll reaches the row above, not Watch.
- Clear search (D35, branch `fix/discover-clear-search`): a Clear search
  chip beside the results, and Back inside the results, return Discover to
  its filters and grid. Story: DiscoverPage__Search (`cleared` shot).
- KShelf draws the focus ring and publishes `focusedItem` when its items
  arrive or rebuild while it has focus (pitfalls). Library opens with the
  ring on the first saved title. Story: KShelf__LateItems.
- Settings survive a relaunch on the TV: every stored preference (language,
  subtitle look, scale) used to read back as its default on devices
  (pitfalls: AA keys lowercased; lint `aa-key-case`). Season tabs scroll to
  the active season when they outgrow the screen (D36).
- Decode checks (D37, branch `fix/decode-level-check`): a `CanDecodeVideo`
  level refusal is asked again at a listed level, so 1080p H.264 (level 4.0)
  is no longer blocked as undecodable; a refused level or profile now offers
  Play anyway. The probe's container also replaces the link's extension
  (D38), so a Torrentio notice video plays instead of "malformed data".
  Packaged as 2.0.8.
- Subtitle delay (D39): on the Delay row, Rewind/Fast-forward step 5 s,
  Left/Right 0.25 s, within 10 minutes either way; the open player menu
  keeps the seek keys. Story: PlayerView__Subtitles (`delay-steps`).
- Torrent wait (D40): Settings > Player, 2, 5 or 10 minutes for phone
  streaming, sent to Stroku Server as `wait=` on `stats.json`. Story:
  SettingsPage__Phone (`torrent-wait`). The warm-up failure now focuses
  its Back button.
- Release 2.0.9 (branch `chore/release-2.0.9`): two different packages were
  built as 2.0.8, `chore/next-release` (2026-10-19: rapid Up, Clear
  search, KShelf ring, prefs, season tabs) and `fix/decode-level-check`
  (2026-10-24: D37, D38). 2.0.9 merges both, plus D39 and D40. Which 2.0.8
  the store runs is unknown.

## Open work

0. Release 2.0.9 (`chore/release-2.0.9`), packaged from bcdb7a3 as
   `out/release/Stroku-2.0.9.pkg`. `device:check --no-install --release`
   on the Hisense TV, now Roku OS 16.0.4: 16 of 17 green, including
   `player-subtitle-delay`, `search-clear-chip`, `board-rapid-up`,
   `search-titles` and `settings-language-persists`. History:
   - `search-clear-chip` (D35, came with `chore/next-release`): Up from the
     first search result focused a rail item, not the Clear search chip
     (pitfall; the page story has no rail). Fixed by D41, green on
     bcdb7a3.
   - `addon-playback`: today's first stream is a 4K file whose bytes are an
     MP4 (`ftyp isom`), so the MKV probe cannot read it and the "unchecked
     4K" warning (D26) takes focus. Content-dependent, not a regression; the
     scenario handles only the Resume dialog.
   `package` printed no Dev ID on OS 16.0.4 (its page parse found none);
   the owner confirms it on the device's Utilities page before uploading.
   Scenarios new or changed since 2.0.7: `player-subtitle-delay` (D39), `board-rapid-up` (Up 120 to 200 ms apart, D34),
   `search-titles` (Back from results lands on the Type chip) and
   `search-clear-chip` (D35), `settings-language-persists` (failed on build
   761fd6f: the registry held Spanish, the UI came back in English). By
   hand: spam Up from a deep Board row and on Discover and Library; Library
   opens with the ring on the first saved title; on a series with 10+
   seasons, Right through the season tabs and Left/Right in the episode list
   keep the active season on screen, edge tabs clip at x 120 and 1800, and
   the ring sits on the active tab (user report 2026-11-22, South Park).
   Torrent wait: with Stroku Server 1.0.3, 5 minutes still ends at the
   phone's 60 s metadata limit; recheck once the phone honors `wait`.
   2026-11-25: uploaded to channel 869649 (static analysis: two warnings,
   "Roku" inside "Stroku" in the name and manifest title) and submitted;
   scheduled for 2026-11-30 17:00 PT. The live 2.0.8 was published
   2026-10-27, so it is most likely the `fix/decode-level-check` build.

0a. Owner (2026-10-09 reports): check
   `r2d2_bitmaps` (port 8080) on the Board and in the player against the
   91.7 MB measured before; a second launch shows Board rows at once;
   built-in subtitles on a "multi sub" release; a drop mid-episode resumes
   at the drop point (console shows `[app] position jumped back` if Roku
   restarted the stream); an anime episode with a wrong duration ends
   without "reconnecting"; a slow 4K phone torrent shows the warning. If
   texture memory still runs high with the player open, release the images
   of screens beneath the player (D25 consequences).
   Then play Solo Leveling S2E1 "2160p SDR 2.0 MKV -Mesc" (Torrentio RD):
   the probe screen must appear (console `[app] probe: HEVC Main 10, level
   6.0`) and Pick another stream must return to the list. The dev channel
   needs the debrid Torrentio link added again (its registry has plain
   Torrentio; the store build's still has the debrid one).
   2026-10-09 on the TV: the probe read 64 KB (206) but `mediaProbeMkv`
   returned invalid for every file, while the same bytes parse in brs-engine.
   After sideloading c341130 or later, run
   `npm run device -- --params probe=https://repo.jellyfin.org/archive/jellyfish/media/jellyfish-3-mbps-hd-hevc.mkv --steps "launch,sleep:15000"`
   and read `[app] probe test:` (head bytes and walked elements) to find the
   device difference. Then check Play converted (1080p) on the -Mesc file.

0b. Owner, after sideloading `feat/addon-catalogs`: with the TV linked to an
   account that has a channel or tv add-on, check the Board rows, Discover
   Type menu, a channel's Videos list, and a live stream (reconnect after a
   network drop, Back and Stop). Account add-ons with streams (e.g. a debrid
   Torrentio installed only in Stremio) now join stream lookups; check that
   lookups still finish. Users' reports: Clarissa (channel add-ons) and Carlos
   (bestcine.dpdns.org live tv; its manifest returned a Cloudflare block to
   curl, so it may refuse the Roku too). In the live player, Up and Left/Right
   must keep focus on the buttons (the scrubber is hidden and not navigable).
   Watched sync (D30, same branch): finish a movie and an episode in Stroku,
   then open Stremio Web; the library must load with both marked. With a
   damaged account, the console shows `[app] repairing N library item(s)`
   once and Stremio syncs again (in the emulator, LibraryPage and
   CalendarPage log it for the removed `fxmt99` fixture item).
   Autoplay (D31, same branch): near the end of an episode the Up next card
   takes focus, counts down, and the next episode's stream starts; Cancel
   and Back keep watching; turning the setting off restores the old end.
   Format filter (D32): check the `[app] decode caps:` console line on the
   TV; launch with `debug=lowcaps` and confirm HEVC/4K streams are marked
   and a DTS file shows the audio warning. User report: AOC Roku TV
   34S5195 played almost nothing on the old app.

0b2. User report (July, 2026-10-19): Install on
   Cinemeta fails with "This manifest provides no stream or subtitle
   resource". Builds up to 2.0.5 accept only `stream`/`subtitles`
   manifests; D29 (2.0.6, rejected in certification) accepts `catalog` and
   `meta`. Cinemeta needs no install on any build: Board rows and `tt` meta
   use fixed Cinemeta hosts. Reply 2026-10-19: the error also shows on a
   fresh install (expected before D29); installed are OpenSubtitles v3,
   Anime Kitsu, AIO Subtitle, Public Domain Movies, One Pace premium, Duck
   streams AIO, Torrentio TB, Comet TB, so stream add-ons exist and "cannot
   watch anything" is unexplained. Asked what happens on Watch and for the
   app version.

0d. Owner, on 2.0.9 (D37): play a 1080p
   H.264 (x264) MKV from Torrentio; the console must show `[app] probe:
   H.264 High, level 4.0, ... canDecode=true` and playback starts. The 4K
   HEVC 6.0 file must still be blocked with no Play anyway. On 2.0.7 every
   such file is blocked with no Play anyway. User reports: Matan (43" Roku
   TV, AIOStreams + TorBox, 2026-10-24) sees exactly this; July's "cannot
   watch anything" (0b2) is likely the same. A Roku Express 3960X (Rockett)
   user (Short Potato) with Torrentio + Real-Debrid gets "malformed data"
   on every video on 2.0.7. Reproduced on the TV: Torrentio's failed-access
   MP4 behind a `.mkv` link (D38, pitfall). On 2.0.9 the user should see
   Torrentio's notice video, which says why Real-Debrid failed (likely an
   expired account or a blocked IP). The probe-to-player handoff
   (`strokuFormat`) is unit-tested in parts only; check it on the TV with a
   stream list that holds such a link.

0e. Verify the Continue watching row (D42): `npm run verify` (the Settings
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

- Goldens on this machine (2026-10-24): `npm run verify` fails at visual
  goldens with 98 failures, 0.8 to 2.3% differing pixels, all on glyph
  edges (layout identical), plus `wait:` timeouts in ShellScreen__QuickActions
  and StreamsScreen__Phone. HEAD without the D37 change fails the same
  (SupportScreen 0.98%), so text rasterizing differs here; git also reports
  `../tools/brs-engine` as owned by another Windows user. Goldens were not
  updated; decide whether to re-baseline on this machine. 2026-11-24 on
  `chore/release-2.0.9`: 99 failures, up to 3.6%, glyph edges only; the
  PlayerView__Subtitles and SettingsPage__Phone goldens were re-recorded
  here for D39/D40, so they may show the same glyph noise elsewhere.
  2026-12-07 after merging main (D42, D43): 99 failures, unit tests
  151/151; Settings goldens differ up to 6% (new Board section, expected),
  the rest glyph noise. Not re-baselined.

- Low-end devices: store analytics (2026-06-01 to 10-07, mostly the old app)
  put 44% of visits on 512 MB, HD-UI hardware. Streams per visit there were
  0.27 against 0.43 on 1 GB FHD hardware, and near zero on Express/Stick
  players (Nemo 0.06, Lakeport 0.11, Rockett 0.13), MIPS (Liberty 0.06,
  Littlefield 0) and Roku 2/3 (Austin 0.03). Stroku 2 has never run on a
  512 MB or 720p device; texture use was 91.7 MB on the 1 GB test TV before
  D25. Lite mode (D28) is the mitigation; measure it on the TV with
  `debug=lite` against a normal launch.

- Branch `fix/memory-and-load-time`: the last full `npm run verify` is
  green, but earlier runs intermittently timed out on `wait:board` in BoardPage and the ShellScreen stories (one
  KFetch task never finishes); the same stories pass when run alone, and the
  baseline (22e11e4) did not flake in two runs. Likely tied to the extra
  KFetch/cachefs work or machine load; rerun the gate, and if it recurs,
  bisect with the emulator log (`Task worker stopped` count). Seen again on
  2026-10-19: 2 of 6 BoardPage__Addons runs with a catalog delay patched into
  `emu.mjs` timed out on `wait:board`, the log going quiet after the first
  KFetch replies, before the delayed URL was requested; 0 of 10 unpatched
  runs did.

- 2.0.9 release build on the TV (now Roku OS 16.0.4): see Open work 0 for
  the per-scenario results.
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
- The KShelf ring fix (focus on build) has not run on the TV; owner:
  sideload, then `npm run device:check -- --no-install` and open Library to
  see the ring on the first saved title without a key press.
- Phone streaming (Stroku Server, D23): the Android app streams a
  public-domain torrent with Range seeks on an emulator; Roku discovery,
  pairing, and playback through a phone are not tested on hardware.
- KImage `fallbackUri` and the lazy library redraw (pages hidden behind the
  player) cannot be shown in brs-engine; both need the TV.
- DTS/TrueHD fallback (D43): untested on a Streambar. Whether a blocked
  track reports `audioFormat` "none", the codec, or fails the stream is not
  confirmed; the player handles all three.
- `ROKU_PASS` is not set in the agent environment, so device:check runs with
  `--no-install` after the owner sideloads.

## Last session

2026-12-26: Stremio profiles (D45, user email): picker, PIN pad, Switch
profile in Settings and quick actions, on `feat/stremio-profiles` from
`chore/release-2.0.11`; version 2.0.12. The owner chose to release it without
a live test (no Supporter account at hand). Checked on fixtures in
brs-engine 2.7.3 on Linux: unit tests, the three ShellScreen__Profile
stories, link sign-in and sign-out, an ended plan, failing profile calls and
malformed getUser answers. Every story that existed before was compared with
2.0.11 in the same renderer. The new stories' goldens still need
`npm run shots -- --update` on the owner's PC. Not run on a TV or against a
real Supporter account: check the profile list, a wrong and a right PIN, a
kids profile, and which profile link.stremio.com signs in.

2026-12-25: Built-in Board rows follow the signed-in account's add-ons (D44,
branch `fix/board-follows-account-addons`, from `chore/release-2.0.9`). In
brs-engine 2.7.3 on Linux, BoardPage, BoardPage__Addons and ShellScreen shots
are pixel-identical to the base branch. The new story BoardPage__Account has
no goldens yet (this renderer differs from the recorded ones): review and run
`npm run shots -- --update BoardPage__Account`. Not run on the TV.

2026-12-07: Merged main (Continue watching row, DTS/TrueHD fallback) into
`chore/release-2.0.9`; main's D25/D26 renumbered D42/D43. Packaged 2.0.10.
Not run on the TV.

2026-12-07: Continue watching row pinned above the Board catalogs, with a
Settings > Interface > Board switch (D42). Built, formatted and linted in a
Linux cloud session; unit tests, goldens and the TV were not run there (no
brs-engine), so run `npm run verify` and check the Board on the TV.

2026-12-07: DTS/TrueHD fallback for Streambars (D43). Unit tests pass in
brs-node 2.7.3 except the existing `test_rows_carry_values_and_hints`
(Boolean vs roBoolean in that engine). Not checked on hardware; needs a
Streambar or a Roku with audio set to stereo and a DTS release that also
carries an AC3 track, plus a DTS-only release for the message.

2026-11-25: Up from the first search result went to the rail on the TV;
KRail now takes focus only from Left (D41). 2.0.9 repackaged from bcdb7a3;
16 of 17 TV scenarios green (`addon-playback` depends on the day's first
stream).

2026-11-24: Merged both 2.0.8 branches into `chore/release-2.0.9` (decode
decisions renumbered D37, D38). User feedback 2026-11-22: season tabs (D36,
already fixed), a longer torrent wait (D40), and subtitle sync past 30 s
with 5 s steps (D39). Stroku Server must still honor `wait=` (its own
repo, 1.0.4).

2026-10-24: 2.0.7 blocked 1080p H.264 as undecodable. Debugger queries on
the TV showed `CanDecodeVideo` matches Level against a list (D37, pitfall).
Unit-tested with recorded answers; refused levels and profiles offer Play
anyway. "malformed data" on a 3960X: Torrentio's notice MP4 behind a `.mkv`
link, reproduced on the TV (D38). Packaged 2.0.8 (ad729a9);
`device:check --release` 14/14 green on that build (Hisense, OS 15.3.4).
Device keyed Dev ID ca8aa4a85400fb07fad274240768eed6d10f601e; the owner
confirms it in the dashboard. Full `npm run verify` is red on goldens only
(see Not verified).

2026-10-19: Combined the open fix branches into `chore/next-release`. The
2026-10-11 work (prefs, season tabs) had never been committed; it is now
`fix/prefs-and-season-tabs`, its decision renumbered D29 to D36.

2026-10-19: KShelf focused before its items arrive (or rebuilt while
focused) drew no ring until the next key; fixed in KShelf, KGrid
`appendItems` hardened the same way. Audit: Library focused its empty
`saved` shelf and Discover its empty first result row (both goldens now
show the ring), Board only on a cached row replaced by a longer or shorter
answer, Calendar (KList) and Discover's grid were fine. One full shots run
crashed BoardPage with a KFetch rendezvous timeout under machine load; it
passed alone. Not run on the TV.

2026-10-19: BoardPage__Addons waits for the new `addonrows` marker before
pressing Down, since add-on shelves appear only once their catalog answers
(pitfalls). Branch `test/board-addons-ready`, cut from
`feat/stream-format-filter`.

2026-10-18: Rapid Up on the Board picked Watch over the row above (mid-scroll
rects); KScrollView `scrollLag` and resting rects in KScene (D34). Not run on
the TV yet.
2026-10-18: No way out of search results short of a restart (user report).
Clear search chip and Back inside the results (D35), on
`fix/discover-clear-search` from `feat/stream-format-filter`. Not run on the
TV yet.

2026-10-17: Add-on catalogs, account add-ons, channels and live tv (D29),
Stremio-compatible `state.watched` with self-repair of damaged library
items (D30), and autoplay with an Up next card (D31), all from user emails,
committed separately on `feat/addon-catalogs`. Then the stream format filter (D32) on
`feat/stream-format-filter`, cut from it.

2026-10-11: TV reports: language reset on relaunch (all prefs did, device
only; reproduced over ECP) and season tabs running off screen with 10+
seasons. Fixed in Prefs and KTabs (D36); both need the TV after a sideload.

2026-10-09: The TV rebooted at the start and at the stop of a stalling 4K
phone stream. Memory, launch time, subtitle, reconnect, and end-detection
fixes (D25, pitfalls). The dev build then still froze the TV on a 4K
stream; a header probe found HEVC level 6.0, so streams are now checked
before playback (D26). The probe has not run on the TV yet.

2026-10-07: TV feedback fixes (see Open work 1), Style setting, Stroku
Server tested on an emulator and pushed to its own private repo.

2026-10-06: slices E to G committed (Library, Calendar, link flow; player
key fixes found on the TV; Discover, Search, deep link; Settings, quick
actions, Support). Parity checklist complete in the emulator. Tooling:
build stamp check in device.mjs, console history ignored before launch,
lint `id-shadowed`, wider shot settle window.
