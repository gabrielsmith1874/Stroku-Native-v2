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

## D25. Continue watching row pinned on the Board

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

## D26. Audio this Roku cannot output falls back to another track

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
