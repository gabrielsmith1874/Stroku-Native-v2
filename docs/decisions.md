# Decision log

Architecture decisions that shape this codebase. Newest last. Each entry is
permanent: to change a decision, add a new entry that supersedes the old one and
mark the old one `Superseded by D<n>`. Never delete or rewrite history.

Format:

```
## D<n>. <Title>
Status: Accepted | Superseded by D<m>
Date: YYYY-MM-DD
Context: why a decision was needed.
Decision: what we chose.
Consequences: what this commits us to, including costs.
```

## D1. Rebuild as a separate project

Status: Accepted
Date: 2026-10-06
Context: `Stroku-Native` grew into a 6,274-line `MainScene.brs` laid out with
hand-placed `Rectangle`/`Label` nodes and system fonts. Restyling it in place
would touch every screen while keeping the clunky structure.
Decision: Build `StrokuNative2` from scratch beside it. No source is shared or
copied; the old app stays the reference for feature behavior only.
Consequences: Features (Stremio auth, library sync, player, subtitles,
settings) must be re-implemented on the kit. `docs/status.md` tracks parity.

## D2. BrighterScript toolchain

Status: Accepted
Date: 2026-10-06
Context: Plain BrightScript has no imports, namespaces, classes, or static
validation, which makes large AI-generated codebases drift silently.
Decision: Source is BrighterScript (`.bs`), compiled by `bsc` (pinned
`brighterscript@0.73.5`) into `out/staging` and zipped to `out/stroku2.zip`.
`autoImportComponentScript` pairs `Foo.xml` with `Foo.bs` automatically.
Consequences: Every build validates scopes and references. Never commit `out/`.

## D3. Target FHD only

Status: Accepted
Date: 2026-10-06
Context: The old app hand-scaled every coordinate between HD and FHD.
Decision: `ui_resolutions=fhd`. All layout is authored in 1920x1080 and Roku
scales it down on HD devices.
Consequences: Thin (1-2 px) lines may soften on HD devices. Unverified on a
real HD device; see `docs/status.md`.

## D4. Design spec is the single source of truth

Status: Accepted
Date: 2026-10-06
Context: Hex colors, sizes, and fonts scattered across XML are the main source
of visual drift.
Decision: `design/tokens.json` (tokens), `design/icons.json` + vendored
`design/icons/*.svg` (icons), and `fonts/` are the only hand-edited design
inputs. `tools/gen.mjs` emits `kitTheme()`, every shape/icon PNG, and the
token/component docs.
Consequences: `gen/` is gitignored and rebuilt by every build, so it cannot go
stale. Committed docs (`docs/tokens.md`, `docs/components.md`) are checked by
`gen --check` in `npm run verify`.

## D5. Shapes are white 9-patches tinted with blendColor

Status: Accepted
Date: 2026-10-06
Context: SceneGraph has no border-radius, borders, or shadows.
Decision: Generate white `.9.png` fills, rings, soft shadows, and corner masks
for each radius in the token set. Components tint them with `blendColor`.
Rounded images use a corner-mask overlay tinted to the surface color, not
`MaskGroup`.
Consequences: Radii outside `kitTheme().shapeRadii` render as the largest
generated radius that fits (`kitFitRadius`). Corner masks need the color of what is behind the image.
`MaskGroup` was avoided because it is costly per poster and not available on
every device.

## D6. Inter static fonts

Status: Accepted
Date: 2026-10-06
Context: Roku system fonts are the most visible "TV app" tell.
Decision: Ship Inter 4.1 static TTFs (Regular, Medium, SemiBold) and
InterDisplay Bold for headings, under `fonts/` with `OFL.txt`.
Consequences: About 1.6 MB of package size. Do not use variable fonts (Roku
font support for them is unreliable). Add weights only when a token needs one.

## D7. Icons are vendored lucide SVGs

Status: Accepted
Date: 2026-10-06
Context: Generation must be offline and reproducible.
Decision: `npm run icons` fetches from Iconify once into `design/icons/`; the
SVGs are committed. `gen` renders 96 px white PNGs.
Consequences: Adding an icon is: edit `design/icons.json`, run `npm run icons`,
commit the SVG.

## D8. Emulator driven by injection, not by editing brs-engine

Status: Accepted
Date: 2026-10-06
Context: The brs-engine checkout in `../tools/brs-engine` is an external tool
shared with other projects.
Decision: `tools/emu.mjs` opens the simulator page with Playwright, passes the
zip bytes to `brs.execute` with deep-link params, sends keys with
`brs.sendKeyPress`, and copies the 1920x1080 canvas. The app signals readiness
by printing `[emu] <marker>`.
Consequences: Never modify files under `../tools`. Screens that need to be
captured must print a marker once they settle.

## D9. Custom spatial focus engine

Status: Accepted
Date: 2026-10-06
Context: Native SceneGraph focus requires each screen to hand-wire
`setFocus` calls and key handlers, which is where most of the old app's
complexity lived.
Decision: `KScene` owns focus. Components declare `focusable`, and arrow keys
not handled by a component move focus to the geometrically best candidate in
the active scope (web TV-style spatial navigation). Containers can remember
their last focused child (`focusMemory`) and trap focus (`focusTrap`).
Scroll containers are scrolled to reveal the new focus.
Consequences: App code never calls `setFocus` directly; use the kit focus API.
The pure selection math lives in `components/kit/lib/Spatial.bs` and is unit
tested headlessly.

## D10. Focus looks: invert controls, ring cards

Status: Accepted
Date: 2026-10-06
Context: Thick colored boxes around the focused item are the most "TV app"
part of the old UI.
Decision: Controls (buttons, rail tabs, chips) invert to a white fill with dark
ink and scale to `focus.scale`. Media cards keep their artwork and get a white
`KFocusRing` plus the same scale. Text under a focused card brightens from
`textMuted` to `text`.
Consequences: Every new focusable control must follow one of the two looks.
Focus is never shown by color alone on a dark fill.

## D11. Focus contract fields

Status: Superseded by D18 (focus target marker only)
Date: 2026-10-06
Context: D9 needs a small, uniform way for components to talk to KScene.
Decision:
- `focusable` (native Group field): a leaf for the engine. Set it in `init()`;
  never declare it in `<interface>`.
- `composite=true` plus `focusRect()` and `focusEnter({rect, direction})`
  functions: one focus target that moves focus internally (KShelf). Its
  children are visuals only and never take native focus; it sets their
  `focused` field.
- `focusMemory` + `lastFocused`: re-entering lands on the last focused child.
- `focusEntry` (node): re-entering always lands here (KRail's active tab).
- `scrollContainer=true` plus `scrollIntoView(node)`: called on every focus
  change inside it (KScrollView).
Consequences: Components declare only the fields they need; KScene reads them
through `kitIsTrue`. Contract changes must update `KScene.bs`, this entry, and
`docs/components.md`.

## D12. Stories are the unit of visual testing

Status: Accepted
Date: 2026-10-06
Context: Agents need to open any component or screen directly and capture it.
Decision: `components/stories/<Name>Story.xml` is the story for kit component
`<Name>`; `story=<Name>` at launch mounts it via `KStoryHost`. The emulator
script for its goldens lives in an `@steps` comment in the same file. A story
that extends a `KScreen` subclass is navigated to as a screen.
Consequences: Every kit component needs a story (lint). Stories show settled
end states with fixture data only.

## D13. Live data in manual runs, network fixtures for goldens

Status: Accepted
Date: 2026-10-06
Context: Goldens must be deterministic; live Cinemeta changes daily.
Decision: The app always calls real URLs. In fixture mode the emulator
harness answers known hosts from `tests/fixtures/` (JSON responses and
generated poster art) and fails any other external request.
Consequences: No test-only branches in app code. Adding a data source means
adding its fixtures.

## D14. Animations are created on demand

Status: Accepted
Date: 2026-10-06
Context: Declaring Animation nodes in every component's XML is verbose and
duplicated.
Decision: `kitAnimate(node, field, value, opts)` creates the Animation as a
sibling of the target, retargets any running tween of the same node+field,
and gives id-less targets a UUID id.
Consequences: A target whose id is shared with a sibling will animate the
wrong node; keep ids unique among siblings. Real-device resolution of
`fieldToInterp` for sibling animations is not yet verified.

## D15. One gate, cheapest check first

Status: Accepted
Date: 2026-10-06
Context: An AI-driven repo drifts unless one command proves the tree is
consistent.
Decision: `npm run verify` runs, in order and stopping at the first failure:
`gen --check`, `bsfmt --check`, `tools/lint.mjs`, `tools/build.mjs` (any bsc
diagnostic fails), brs-cli unit tests, then emulator goldens for every story.
`--fast` skips goldens for the inner loop only.
Consequences: Goldens need the simulator and take about 45 s. Rules a script
can check go into `tools/lint.mjs` with a `Fix:` message; AGENTS.md lists the
rest as prose.

## D16. Lint rules and the 400-line cap

Status: Accepted
Date: 2026-10-06
Context: The old app collapsed into one 6,274-line file, and app code reached
for raw nodes and literal colors.
Decision: `tools/lint.mjs` enforces the rules listed under "Hard rules" in
AGENTS.md, including a 400-line cap per `.bs` file. A single line can opt out
with `lint-allow: <rule> <reason>`.
Consequences: Large screens are split into child components and `lib/`
files from the start.

## D17. Brand logo drives channel art and accent

Status: Accepted
Date: 2026-10-06
Context: The owner has an existing Stroku logo (purple tile with a white S
and play mark).
Decision: The square master lives in `design/brand/logo.png` (copied from
`../website/assets/stroku-native-logo-balanced.png`). `gen` composes the
home-screen posters, splash screens, and the rail logo from it. The accent
token moved from `#7C5CFF` to `#A259FF` to sit with the logo's purple.
Consequences: Replace the logo by replacing that one file and running
`npm run gen`.

## D18. `navigable` marks focus targets

Status: Accepted
Date: 2026-10-06
Context: D11 used the native Group `focusable` field, whose behavior
differs between brs-engine and devices. (The zero-candidates bug on the TV
turned out to be `isSubtype("Group")`; see pitfalls.)
Decision: Focus targets declare
`<field id="navigable" type="boolean" value="true" />`. KScene collects
nodes whose `navigable` is true. Everything else in D11 stands.
Consequences: Lint rule `native-focusable` rejects reading or setting
`focusable`. The scaffolder and docs use `navigable`.

## D19. The TV is part of the gate

Status: Accepted
Date: 2026-10-06
Context: Three bugs in one session passed every emulator check and broke on
the Roku (base-class onKeyEvent, isSubtype("Group"), synchronous image
loads). There is no official Roku emulator.
Decision: `npm run device:check` sideloads and runs scripted scenarios on the
owner's Roku, asserting the focused node through ECP `/query/app-ui` and
watching the BrightScript console. It is required for work touching focus,
keys, timing, or playback. bslint (`@rokucommunity/bslint`) runs as a bsc
plugin for device-only runtime errors the emulator tolerates.
Consequences: Device checks need the Roku on the LAN (`ROKU_HOST`) and, for
installs, the owner's `ROKU_PASS` in their environment. Agents never type
the password.

## D20. Services on m.global, pages in a shell

Status: Accepted
Date: 2026-10-06
Context: Several screens share add-ons, the Stremio account, and settings,
and the old app kept all of it in one scene file.
Decision: Non-visual service nodes (SettingsService, AddonService,
AccountService) are created by KScene from the `services` map Main sets,
and published on `m.global` (`settings`, `addons`, `account`). They expose
state as fields and actions as interface functions, and report user-facing
results through a `notice` field that the shell shows as toasts. Tabs are
pages (KScreen subclasses) inside ShellScreen, created on first visit and
kept; detail flows (series, streams, player, search) are pushed screens.
The registry section and keys match the old app, so its add-ons and Stremio
sign-in carry over.
Consequences: Pages never define `onKeyEvent` so stories can extend them;
row-level actions use kit events (`selected`, `contextAction`). Back on a
tab is handled by ShellScreen through KScene's `handlesBack` hook.

## D21. Screen key hooks instead of screen key handlers

Status: Accepted
Date: 2026-10-06
Context: Quick actions (`*` anywhere nothing else uses it), the Settings
slider, and per-screen `*` behavior needed keys at screen level, but a
screen with `onKeyEvent` cannot be extended by its stories (device pitfall,
lint `extends-key-handler`).
Decision: KScene offers unused keys to the top screen through hooks:
`handlesBack`/`handleBack` and `handlesOptions`/`handleOptions`. The shell
passes `*` to the visible tab page first, then shows the quick actions.
Controls that must capture keys while active are kit components (KSlider,
KMenuDialog) that own their `onKeyEvent`.
Consequences: Screens stay free of `onKeyEvent`. New screen-level keys get a
hook in KScene rather than a handler on the screen.

## D22. HD shape set for 720p devices

Status: Accepted
Date: 2026-10-06
Context: The app is FHD-only (D3) and Roku scales it down on HD devices. If
9-patch corners keep their pixel size there, FHD corners would be too
large and small boxes would fall below a patch's minimum size. No HD
device is available to check.
Decision: `tools/gen.mjs` writes every fill, mask, ring, and shadow 9-patch
twice: FHD in `images/kit/shape/`, and at 2/3 size in
`images/kit/shape/hd/` (same file names, keyed by FHD radius).
`kitShapeDir()` picks `hd/` when `roDeviceInfo` reports a UI resolution
other than FHD.
Consequences: If Roku does scale 9-patch corners, HD corners come out
slightly smaller than designed, never broken. Verify on a Roku player set
to 720p when one is available; `tools/emu.mjs --mode 720p` only proves the
files load (the emulator draws the FHD scene at full size).

## D23. Phone streaming (Stroku Server) is optional; Real-Debrid stays recommended

Status: Accepted
Date: 2026-10-07
Context: Without a debrid service, add-ons such as Torrentio return only
torrents, which a Roku cannot play. The owner wants a path that does not
need Real-Debrid, without making it the default.
Decision: A separate Android app, Stroku Server (repo StrokuServer), streams
torrents over Wi-Fi at Stremio-server paths (`/{infoHash}/{fileIdx}`, port
11470). Stroku keeps a `streamServer` preference (off by default) under
Settings > Player > Phone streaming; the phone app can fill it through the
setup server (`POST /server` on 8324). When set and `/status` answers,
torrent results become playable, are badged "Phone", and are listed after
direct and debrid links. Every user-facing string names Real-Debrid as the
recommended way.
Consequences: Phone playback depends on the phone staying on and on the
release's codecs; there is no transcoding. A new torrent can take a minute to
find peers, longer than the Roku player waits for data (it fails with "reader
pick stream error: timed out"), so the stream screen first polls
`/{hash}/{idx}/stats.json` and opens the player once the phone has the start
and end of the file (servers without that endpoint answer 404 and play at once).

## D24. Subtitle look, delay, and add-on are first-class; drops reconnect

Status: Accepted
Date: 2026-10-07
Context: On the TV the subtitle band spanned the screen for one word, the
delay control (Left/Right inside the subtitle menu) went unnoticed, there
was no subtitle add-on until the user found one, and a debrid stream that
closed mid-episode reported "finished", so the app marked the episode
watched, dropped the resume point, and returned to the stream list.
Decision: `subtitleStyle` (Box, Bar, Outline, Shadow; default Box) chooses
the look; Box fits the longest line. The player's subtitle menu starts with
Delay (±0.25 s), Style, and Size rows. OpenSubtitles v3 is added to the
installed add-ons once per device (`subtitleAddonSeeded`), so a removal
sticks. The track picked in the player is remembered per title
(`subtitleChoices`) and beats the default-language rules. `playerEndKind`
treats a stop more than 30 s before the end as a drop: the player reloads
the stream at the last position up to three times, then saves progress and
leaves with a message.
Consequences: Real ends within 30 s of the duration count as watched, as
before. A title whose duration is unknown still ends on "finished".

## D25. Texture memory budget, cached Board rows, slow phone streams

Status: Accepted
Date: 2026-10-09
Context: The TV rebooted at the start and at the stop of a stalling 4K phone
stream, with the channel holding 91.7 of 100.7 MB texture memory. Every
launch waited for eight catalog fetches, and backdrops loaded only after
focus rested.
Decision: KImage `decodeScale` decodes full-screen backdrops at 2/3 (their
1280x720 source size). KShelf and KGrid set `load = false` on cards far from
view, which clears the poster. Board rows use `kitFetch(url, handler, { cached: true })`: the
KFetch task answers first from the body saved in `cachefs:` by the last
success (file names are MD5s, since catalog URLs can hold add-on keys), then
from the network only when the body changed. The
preview prefetches the two neighbors' backdrops into hidden KImages with the
same size and decode scale once focus rests. A phone stream whose download
rate is under 80% of size over runtime shows a warning with Back (primary)
and Play anyway. Embedded subtitle tracks always render natively; they come
before add-on tracks with the Native renderer and after them with the custom
one, so its style and delay stay in use by default.
Consequences: Posters far off screen fade in again when scrolled back to. A
cached row can show stale titles for a second. Releasing the images of
screens beneath the player is not done; whether Roku frees a cleared
texture at once still needs `r2d2_bitmaps` on the TV. The per-title subtitle
choice stores a language, so of two tracks in one language the first in the
list is picked again. Only phone streams get the speed check; a debrid 4K
stream over Wi-Fi has none.

## D26. Probe a stream's video track before playing it

Status: Accepted
Date: 2026-10-09
Context: A 4K anime release (HEVC Main 10, level 6.0, 3840x2160, 8 Mbps)
lagged and then froze and restarted the owner's Hisense Roku TV, every time,
with the channel idle. Roku accepted the file; its 4K decoder is specified to
level 5.1. No player setting avoids this; only not playing the file does.
Decision: Before the player opens, StreamsScreen reads the first 64 KB of
an http(s) stream (`kitFetch` with `bytes`, which cuts a download off at that
size even when the server ignores Range) and parses the MKV video track
(`mediaProbeMkv`). If `roDeviceInfo.CanDecodeVideo` says no, or the track is
HEVC above level 5.1, a screen explains why and offers Pick another stream
; no Play anyway, since such a file restarted the TV every time. When the
list holds other 4K links, Play another 4K version comes first: it probes up
to five of them in list order and plays the first the TV can decode
(unreadable ones are skipped), keeping playback native 4K. An unreadable 4K stream (Torrentio labels it
"4k") gets a "could not check" message with Play anyway; other
unreadable files (MP4 with a trailing moov, no answer in 10 s) play as
before. Stories skip the probe (`story` flag).
Consequences: Every play waits for one ranged request first. MP4 and
non-MKV containers are not checked. The HEVC level rule comes from one TV;
AVC and AV1 rely on CanDecodeVideo alone.

## D27. Play undecodable Real-Debrid files as Real-Debrid's 1080p transcode

Status: Accepted
Date: 2026-10-09
Context: The 4K file that froze the TV needs 9 decoded-picture buffers; HEVC
level 5.1 allows 6 at 4K, so relabeling its level would not help, and a Roku
cannot transcode. Real-Debrid's streaming service offers HLS H.264 encodes of
a file it holds (1080p 8 Mbps "high", checked: H.264 + AAC in TS).
Decision: When the probe warns and the stream is a Torrentio Real-Debrid
link, the warning's primary action is Play converted (1080p). The key comes
from the link (`/resolve/realdebrid/{key}/`); the probe's request already
made Real-Debrid list the file, so the app finds it in `/downloads` by
`behaviorHints.filename` and plays `/streaming/transcode/{id}` `apple.high`.
When `CanDecodeVideo` accepts 4K H.264, Play converted (4K) comes first: the
`apple.original` encode, measured at 3840x2160 H.264 Baseline, about 15
Mbps, labelled level 3.1, delivered at about twice real time.
Consequences: Converted playback is H.264 with one audio track and no
embedded subtitles (add-on subtitles still work). Whether this TV plays the
4K encode with its understated level is not yet tried. Other debrid services and
direct links get only Pick another stream and Play anyway.

## D28. Lite mode for 512 MB devices, detected by HD UI or low memory

Status: Accepted
Date: 2026-10-09
Context: Store analytics put 44% of visits on 512 MB Rokus, with far fewer
streams per visit than on 1 GB devices (docs/status.md). No such device is
available and the owner will not buy one. In Roku's hardware table every
512 MB device has an HD UI and every 1 GB or larger one an FHD UI.
Decision: `kitLite()` is true on a non-FHD UI, after Roku reports low or
critical general memory (Main listens with EnableLowGeneralMemoryEvent and
sets `m.global.kitLite`), or with `debug=lite`. In lite mode `kitAnimate`
jumps to the end value, KImage decodes full-screen art (decodeScale below 1)
at half size, KShelf keeps 2 cards beyond the window loaded (not 8) and
KGrid 1 row (not 3), the preview skips neighbor prefetch, and the Board
loads 5 catalog rows instead of 8.
Consequences: Lite devices lose motion and three Board rows. Its effect is
measured on the FHD test TV with `debug=lite` (r2d2_bitmaps); real 512 MB
behavior stays unverified.


## D29. Catalogs, meta, and add-ons from the Stremio account

Status: Accepted (supersedes the parity rule that installed add-ons supply
only streams and subtitles, and the fixed YouTube row and search)
Date: 2026-10-17
Context: Users installed channel and live tv (`type: "tv"`) add-ons in their
Stremio account and saw nothing in Stroku: add-ons were only those typed in
on the Roku, catalog-only manifests were refused, and catalogs came from fixed
hosts. The fixed YouTube row came from `v3-channels.strem.io`, whose manifest
has `catalog` and `meta` but no `stream` (Stremio plays `ytId` in its own
player), so none of its videos could play on a Roku.
Decision: When signed in, AddonService fetches `addonCollectionGet` and
merges the account's add-ons after the local ones, read-only, dropping
duplicate manifest ids (the Roku copy wins) and loopback add-ons such as
Local Files. Manifests with `catalog` or `meta` are valid. Browsable add-on
catalogs (no required extra except a genre with options) add Board rows after
the seven built-in ones, up to 15 rows in all, made only once a catalog
answers with titles, and add their types, catalogs and genres to Discover.
Hosts the built-in rows already cover (Cinemeta, Kitsu, Public Domain Movies)
and YouTube give no rows. Meta for ids other than `tt`/`kitsu:` comes from
the first add-on serving it. Channels open the episode screen as a flat
"Videos" list in add-on order; `tv` items go straight to streams and play as
live: no scrubber, seeking or speed, a stop after playing reconnects, and no
progress sync. Search covers Cinemeta movies and series only.
Consequences: Lite mode keeps 5 rows, all built-in, so add-on catalogs show
only in Discover there. Poster cards stay portrait for `posterShape: square`.
Channel progress is written as a series watched bitfield. Add-on catalog
search and pagination are not done. Account add-ons cannot be removed on the
Roku.

## D30. Write `state.watched` the way Stremio reads it, and repair bad items

Status: Accepted
Date: 2026-10-17
Context: A user's Stremio for Windows and Web failed every library sync with
`result[0].state.watched: Not enough components` after watching in Stroku.
stremio-core parses `watched` as `{anchor video id}:{anchor length}:{base64
zlib bitfield}` and one unparseable item fails the whole `datastoreGet`.
Stroku (and the old app) wrote the bare movie id for movies, and for series
wrote the video count as anchor length with bits in raw `meta.videos` order,
so Stremio shifted every bit by `length - anchorIndex - 1`.
Decision: Follow stremio-core: movies leave `watched` null and set
`flaggedWatched = 1`; a finish counts once per video (`flaggedWatched`
resets when the video changes, as Stremio's player does); series and channel
bits index videos sorted by season, episode, release time (videos without
both season and episode first); the anchor is the last watched video and the
length its index + 1; reads apply the anchor offset. On every library load,
items whose `watched` does not parse are re-put with `watched` cleared
(`flaggedWatched` set when `timesWatched` > 0) and a new `_mtime`, in one
`datastorePut`; nothing else in them changes.
Consequences: Accounts damaged by earlier builds heal the next time Stroku
2 loads the library, without the user doing anything. Series values written by
earlier Stroku builds parse, so they are not repaired; their marks stay
shifted until the episodes are watched again or marked in Stremio. Skipped
under `debug=nosync`.

## D31. Autoplay the next episode with an Up next card

Status: Accepted (supersedes "No autoplay at the end" in docs/parity.md
section 5)
Date: 2026-10-17
Context: A user (Torrentio with Real-Debrid) asked for autoplay: at the
natural end of an episode the player went back to the stream list, so every
episode needed Next episode or a new pick.
Decision: A Player setting, Autoplay next episode, on by default. With a next
video (series and channels, never live tv), the PlayerUpNext card shows in the
last 10 s with a countdown, Play now, and Cancel; the stream's own end plays
the next video through the Next episode route (StreamsScreen with `autoPick`,
the same list position), after saving the finish. When the end time is
unknown (no duration, or one well over the listed runtime), the card appears
at the end with a 10 s countdown. Cancel or Back keeps watching; after the
end it leaves to the stream list as before. Autoplay never cuts a title short:
the countdown reaching 0 waits for the stream to finish.
Consequences: The next episode can start on a different release than the
user would pick (same list index). Device check needed: card focus, Back,
and the move to the next stream on the TV.

## D32. Judge streams against what this TV decodes

Status: Accepted
Date: 2026-10-17
Context: A user on an AOC Roku TV (34S5195) could play almost nothing and
asked for a format filter. Low-end Rokus often lack HEVC, 10-bit HEVC, 4K,
AV1, Dolby Vision, or DTS/TrueHD audio, and release names say which a file
uses. The pre-play probe (D26) only caught video, one pick at a time.
Decision: `streamFormats` reads codec tokens from a stream's name, title,
description, and `behaviorHints.filename`; StreamsScreen asks the firmware
once per list (`CanDecodeVideo` for HEVC Main and Main 10 at level 4.1, 4K as
HEVC or H.264 at level 5.1, AV1; `CanDecodeAudio` for DTS, TrueHD, E-AC3;
`GetDisplayProperties().DolbyVision`). A Player setting, Streams this TV
can't play, chooses Mark (default: dimmed, reason shown, listed last), Hide
(left out, count in the title), or Show all. Hide never empties a list: if
every stream is unsupported, all show marked with a warning. The probe also
reads the first MKV audio track and warns, with Play anyway, when the TV
cannot decode it. `debug=lowcaps` pretends to be an H.264-only Roku.
Consequences: Labels are a guess, so a mislabelled stream can be marked
wrongly; Mark keeps it reachable, and the probe still checks the real file.
DTS answers can change with the connected sound system. HDR10 on a non-HDR
screen is not flagged (it plays tone-mapped), only Dolby Vision without an
HDR layer. Next episode and autoplay pick by list position, which now
follows the marked order.

## D33. Channel Store certification: RSG 1.3 and the memory monitor

Status: Accepted
Date: 2026-10-18
Context: Static analysis of the 2.0.6 package failed with two errors: the
manifest must declare `rsg_version=1.3`, and RSG 1.3 needs the store's
minimum firmware set to 15.1. Roku blocks uploads without both from
2026-10-01, and also flags channels that skip the roAppMemoryMonitor API.
Decision: The manifest declares `rsg_version=1.3` (no code change: 1.3 keeps
the observer model) and drops the deprecated `subtitle` key. Main creates
roAppMemoryMonitor, enables memory warnings, logs the channel limit, and turns
on lite mode (D28) on the first warning; the roDeviceInfo low-memory event
stays for devices without the monitor. KFetch no longer calls
`InitClientCertificates`, which only matters for Roku's own client
certificate. The minimum firmware is set in the Developer Dashboard by the
owner.
Consequences: Devices below Roku OS 15.1 keep their installed version and
get no updates. The "title contains Roku" warnings come from the name
Stroku and stay.

## D34. Focus moves use resting geometry inside scroll containers

Status: Accepted (extends the D11 contract kept by D18)
Date: 2026-10-18
Context: D9 picks the geometrically best candidate from scene rects. A key
pressed while KScrollView still animates measured the rows mid-scroll against
fixed controls outside it, so rapid Up on the Board picked Watch over the row
above (see pitfalls).
Decision: A `scrollContainer` also provides `scrollLag()`, the px its content
still moves before the running scroll settles. `moveFocus` passes the origin
and every candidate rect through `kitRestingRect`, which adds the lag of each
scroll container ancestor, scaled into scene space. Candidates are not limited
to the origin's container; only their positions change.
Consequences: Focus moves read the layout as it will be, not as drawn.
`focusFirst` and composites' internal moves (KShelf's own horizontal scroll)
still use drawn rects. With `debug=focus`, `[kit] move` candidates print
resting rects while `[kit] focus` prints drawn ones, so the two disagree
mid-scroll by design. The Board's at-rest margin of 9 px between the row above
and Watch stays a tested invariant in `tests/unit/Spatial.test.brs`.

## D35. Clear search chip, and Back inside results clears them

Status: Accepted
Date: 2026-10-18
Context: Search results replace the Discover chips and grid, and nothing
led back: users had to restart the channel. The old app had no clear action
either; any filter change dropped the results, but in Stroku 2 the chips are
hidden while results show.
Decision: The results header carries a Clear search chip, right-aligned with
the grid's last column. It is the page's first focus target until results
arrive, and the only one when there are none. Pressing it, or Back while
focus is inside the results, drops answers still in flight and browses again
with the filters from before the search (a pending See All catalog
included), with focus on the Type chip. Back from the rail keeps its tab
meaning and goes to Board, the same rule as Board and Library (focus inside
the rows).
Consequences: Back takes two presses from search results to Board. Clearing
resets `params` to `{}` so the same search can run again.

## D36. KTabs scroll to the active tab inside `viewportWidth`

Status: Accepted
Date: 2026-10-11
Context: A series with ten or more seasons made the season tabs run past
the right edge of the screen, so the active season was off screen while
Left/Right in the episode list changed it.
Decision: KTabs takes `viewportWidth` (0 keeps the old unbounded row). When
the row is wider, it clips with `clippingRect` and reveal-scrolls like
KShelf: it moves only when the active tab would leave the viewport, with
80 px of the neighbor peeking. Tabs wholly outside are hidden, since the
emulator ignores `clippingRect`. The baseline track stays outside the
scrolling group and anchors `focusRect`. SeriesScreen uses 1680, the
episode list width.
Consequences: Goldens show at most one partly visible tab spilling past each
edge, which a device clips. The focus ring position under scroll is checked
only on the TV.

## D37. Ask a level refusal again; Play anyway for level and profile refusals

Status: Accepted (supersedes how D26 and D32 read `CanDecodeVideo`, and
D26's hard block for level and profile refusals)
Date: 2026-10-24
Context: 2.0.7 was the first release whose probe parsed headers on devices
(D26). A user's Roku TV then refused every stream, including H.264 High
level 4.0 at 1920x1080, with no way past the warning. On the owner's
Hisense, `CanDecodeVideo` lists the H.264 levels it accepts as `4.1` and
`4.2` and refuses any other value, lower ones included. It refuses one key
at a time, level before profile, and names that key in `updated`.
Decision: All video checks go through `mediaProbeRefusal(di, q)`, which
returns the refused key. When it is the level, it asks again at the lowest
listed level at or above the file's, so the profile is still checked; a
file above every listed level stays refused. `mediaProbeVerdict` then plays
the file, warns with Play anyway (a refused level or profile), or warns
without it (any other refusal, no answer, or HEVC above 5.1, which froze the
TV although the firmware accepted it).
Consequences: A file below the listed levels counts as decodable, since a
decoder that handles a level also handles the lower ones. A level or profile
the TV truly lacks can now be played anyway; such a file may stall or fail,
but only the HEVC 6.0 case is known to restart a TV. The warning still says
a 1080p stream will play fine, which reads oddly for a 1080p High 10 file.
The other-4K search only plays versions that pass cleanly.

## D38. The probed container overrides the link's extension

Status: Accepted (extends D26)
Date: 2026-10-24
Context: A Roku Express 3960X user on 2.0.7 got "malformed data" on every
stream. When Torrentio cannot use the debrid account (expired, wrong key,
blocked IP), its `.mkv` resolve link redirects to an MP4 notice video
(`/videos/failed_access_v3.mp4`). The player set `streamFormat` from the
link's extension, so Roku parsed an MP4 as MKV and failed with code -5. The
same MP4 without the `.mkv` hint plays on the TV.
Decision: The probe also names the container its 64 KB show
(`mediaProbeContainer`: EBML is `mkv`, an `ftyp` box is `mp4`). When the
played stream is the probed URL, StreamsScreen passes it on as
`stream.strokuFormat`, which the player uses before the extension guess.
Consequences: The notice video now plays and tells the user what Torrentio
found, as in Stremio. Links that skip the probe (search box links, the
`contentId` deep link, phone streams) still use the extension. HTML error
pages are not detected and still end in a player error.

## D39. Subtitle delay: 5 s steps on Rewind/Fast-forward, limit 10 minutes

Status: Accepted (replaces the 30 s limit from the old app's parity)
Date: 2026-11-24
Context: A user could not sync subtitles that were far off (an episode
without the recap its subtitle file was timed for). The Delay row moved
0.25 s per Left/Right press within 30 s either way, so a minute-long offset
was out of reach.
Decision: On the Delay row, Left/Right step 0.25 s and Rewind/Fast-forward
5 s (`playerSyncStep`), within 600 s either way; Replay resets. While the
menu is open it keeps Rewind, Fast-forward and Replay on every row, so they
never reach PlayerView's seek handling (which hid the overlay under the open
menu). The hint names the keys with the remote's symbols (`◀▶ 0.25 s ·
◀◀▶▶ 5 s`), since KListItem leaves its subtitle 45% of the row and every
spelled-out version was cut off.
Consequences: A limit stays so the value column and `Str()` keep a short,
exact label. Ten minutes needs 120 Fast-forward presses; files that differ
by a whole cut are out of scope. Each press still writes the per-title
offset to the registry, as before.

## D40. Torrent wait setting for phone streaming

Status: Accepted
Date: 2026-11-24
Context: A user asked for a longer wait on torrents that take 60 to 90 s to
start, as in Stremio. Phone streaming gave up after 2 minutes on the TV
(`pollWarm`), and Stroku Server 1.0.3 stops looking for the torrent's
metadata after 60 s.
Decision: Settings > Player > Torrent streams has Torrent wait: 2 (default),
5 or 10 minutes, stored as `torrentWaitMinutes`. The warm-up gives up after
that long, and every `stats.json` poll carries `wait=<seconds>` so Stroku
Server 1.0.4 can use it as its own deadline from the first request. A
missing or damaged value waits 2 minutes (`streamWaitSeconds`).
Consequences: Until the phone app honors `wait`, a longer setting only
extends the buffering stage; the hint says so. Debrid and direct links are
unaffected: their wait is the Roku player's own and cannot be set.

## D41. Up and Down never enter the rail from the page

Status: Accepted (extends the D11 contract kept by D18)
Date: 2026-11-24
Context: On the TV, Up from the first search result focused a rail icon
instead of the Clear search chip (D35), which sits above the grid's last
column. The rail icons beside the top of a row qualify as "above" for the
spatial picker, and any icon fully above the row scores better than a target
far to the right. Weights could not fix it without breaking other moves;
`test_down_prefers_wide_row_over_offaxis_rail` already guarded the same
trap for Down.
Decision: Containers may declare `focusDirections`, the moves that enter
them from outside (missing or "": any). KScene leaves such a container out
of a move's candidates unless the move starts inside it
(`kitSpatialEnters`). KRail declares "left", so only Left enters the rail;
Up and Down inside the rail are unchanged.
Consequences: Up or Down with nothing else that way in the page now does
nothing instead of jumping to the rail (for example Up from Board's Watch
button). Page stories run without the rail, so this shows only in
ShellScreen stories and on the TV.

## D42. Continue watching row pinned on the Board

Status: Accepted
Date: 2026-12-07
Context: A user asked for a Continue watching row at the very top of the
Board, above the catalog rows (as Nuvio does), with a setting to turn it
off.
Decision: `libraryContinueItems` lists library documents with
`state.timeOffset > 0` (not removed, history-only `temp` titles included),
newest first, at most 20. BoardPage inserts that row above the catalogs
while it has titles and the `boardContinueWatching` preference (default
`"true"`, Settings > Interface > Board) is on; an empty row is removed
from the tree, not hidden, so the page height and Up/Down skip it. When it
shows before any catalog loads, its first title fills the preview.
Consequences: Finished titles leave the row because finishing resets
`timeOffset` to 0. Next-up episodes of series whose last episode was
finished are not listed; that would need series metadata per title.

## D43. Audio this Roku cannot output falls back to another track

Status: Accepted
Date: 2026-12-07
Context: A user's Roku Streambar refused DTS and TrueHD releases that play on
their Roku TV. A Streambar (and a Roku on speakers with no DTS or TrueHD
path) can neither decode nor pass those codecs through, and Roku OS does not
switch tracks for us. A Roku client cannot transcode a debrid or add-on URL.
Decision: `audioBlockedCodecs` asks `roDeviceInfo.CanDecodeAudio` once, with
and without `PassThru`, for `dts` and `mat` (Roku's name for TrueHD). The
default track pick skips a track whose label names a blocked codec. When
`audioFormat` reports `none` or a blocked codec while playing, or the stream
fails before playing on one, the player moves to another track
(`playerFallbackAudio`: same language first, then a track naming a playable
codec, then one naming none) and toasts what it did; a failure reloads the
stream on that track. With nothing left it says the release's audio is
unsupported and suggests Dolby Digital, DD+ or AAC releases. A track the
user picks from the Audio menu is kept and only warned about.
Consequences: Releases with a compatibility AC3/EAC3 track play on a
Streambar. TrueHD-only and DTS-only releases still cannot; the fix for those
is picking another release (a stream-list hint would be a follow-up).

## D44. Built-in Board rows follow the signed-in Stremio account

Status: Accepted (amends D29)
Date: 2026-12-25
Context: A user removed the anime catalogs in the Stremio desktop app and
still saw Trending and Popular anime on the Board. The seven built-in rows
are fixed URLs; D29 added the account's catalogs after them but never took a
built-in row away.
Decision: Each built-in row names the add-on catalog it stands for (host,
type, id). When signed in, a row shows only while an account add-on, or one
installed on this Roku, lists that catalog; so removing Kitsu, or one catalog
of a customized Cinemeta, removes the row. The hidden rows are stored
(`boardHiddenRows`), so they do not flash at the next launch and stay hidden
offline. An error answer or an empty collection changes nothing. Signed out,
all seven rows show.
Consequences: Signed-in users who never installed Kitsu or Public Domain
Movies in Stremio lose those rows; installing the add-on, there or on the
Roku, brings them back. Stremio changes arrive at launch or with Reload on
the Add-ons tab. Row order stays Stroku's. Discover keeps its built-in anime
type. On lite devices the freed rows go to add-on catalogs.

## D45. Stremio profiles

Status: Accepted (amends D29)
Date: 2026-12-26
Context: A user asked for the profiles of Stremio's Supporter plan (up to six
per account, optional 4-digit PIN). Stroku kept one auth key, the account's.
Stremio does not document the calls; they are read from stremio-core
(`types/api/request.rs`, `models/ctx/update_profile.rs`): `getUser` lists the
profiles in `premiumPrefs.userProfiles`, and `premiumPrefs/authenticateProfile`
with the account key, a profile id and its PIN ("" for none) answers with a
key for that profile (error 54: wrong PIN).
Decision: `stremioAuthKey` stays the key in use, so library, progress and
add-ons follow the profile unchanged; `stremioAccountKey` keeps the linked
key, which opens the others. ProfilesScreen ("Who's watching?") opens once
for an account with several profiles, and later from Settings > General and
the quick actions. The last profile is kept between launches, but one with a
PIN asks for it at every launch: until then the picker cannot be dismissed,
`*` does nothing, and a deep link waits. PINs are never stored. Only a
profile Stremio has opened for Stroku once asks: the linked account keeps
working as before if that undocumented call ever fails. A switch
clears the library, drops late answers of the previous profile, and rebuilds
the shell. A profile that may not manage add-ons gets its own Stremio add-ons
and the built-in subtitle add-on, not others installed on this Roku, and
cannot add or remove any.
Consequences: Built on an undocumented API that may change. An account without
profiles sees no difference. Board, Discover and search still show Stroku's
built-in catalogs to a kids profile; only its add-ons limit what plays.
Settings such as subtitles are shared by all profiles. Creating and editing
profiles stays in Stremio.
