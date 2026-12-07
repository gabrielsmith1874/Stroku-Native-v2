# Pitfalls

Traps hit in past sessions, with the fix. Add an entry the moment you lose
time to something non-obvious. Group by area; keep each entry to symptom,
cause, fix.

## Tooling

- **Editing JS through Python string literals corrupts regexes.** A `\b`
  in a Python string becomes a backspace and `\n` a newline. Use the
  Edit tool, or raw strings, for code containing backslashes.
- **Device logs without a password:** `tools/device.mjs` launches the dev
  channel and sends keys over ECP (port 8060) and reads the BrightScript
  console on port 8085. Sideloading still needs the developer password,
  which only the owner enters (`npm run sideload`).

- **Playwright "Executable doesn't exist" for chrome-headless-shell.**
  Cause: a newer Playwright expects a browser build that is not installed.
  Fix: `playwright` is pinned to `1.62.1` (exact), matching the installed
  `chromium-1234`. Upgrade only together with `npx playwright install chromium`.
- **`git` in `../tools/brs-engine` fails with "dubious ownership".**
  Do not work around it; that checkout is read-only for this project (D8).
- **`npm start` in brs-engine opens a desktop browser window.** Its script
  passes `--open`. `tools/emu.mjs` runs `webpack serve --no-open` from
  `packages/browser` instead and reuses a server already on port 6502.
- **`brs-cli` prints `'wmic' is not recognized` on Windows.** Harmless noise.
- **The old repo's `.gitignore` ignores `*.md` and `*.png`.** Never copy it;
  it would silently drop docs and golden screenshots.

- **AddonsPage goldens failed by 0.06% on icons only (2026-10-18).** One full
  `npm run verify` run; the story passed alone with and without the change
  under test, and the next full run was green. Rerun before chasing an
  icon-only diff.

- **A story step `key:fastforward` is "never acknowledged by the app".**
  brs-engine names the keys `fwd` and `rev` (onKeyEvent still gets
  `fastforward` and `rewind`), so the step sent an unknown key. Steps use
  the ECP names in both tools: `key:fwd`, `key:rev`, `key:replay`.

- **bsc: "Cannot use reserved word 'run' as an identifier".** A Task's
  `functionName` cannot be `run`; KFetch uses `fetch`. Builtins such as `tab`
  and `pos` are reserved too; bsc reports them, so rename and move on.

## Emulator vs device

- **Remote images fail only in the emulator with "Failed to execute 'send' on
  'XMLHttpRequest'".** `images.metahub.space` answers 307 to
  `live.metahub.space` without CORS headers; the simulator downloads with
  browser XHR, a Roku does not care. `tools/emu.mjs` routes every external
  request through Node and adds CORS headers. Do not "fix" image URLs in app
  code for this.
- **"frame never settled" or a blank golden.** The simulator occasionally
  exposes a blank frame, so shots wait for two identical, non-blank frames.
  A story with a perpetual animation (a spinning KSpinner) can never settle;
  pause it in the story (`spinning="false"`).
- **A golden recorded the wrong state.** The emulator dropped a key while
  the render thread was busy loading images, and `--update` saved what was
  on screen. In story runs KScene prints `[emu] key:<name>` for every key
  release; the harness waits for it and resends once. Look at every new
  golden before accepting it.
- **Key presses sent quickly are dropped.** `brs.sendKeyPress` holds the key
  for 300 ms by default and a press that starts during the hold is
  swallowed. The harness holds for 50 ms and waits 150 ms between keys.
- **A visible color change passed the goldens.** pixelmatch's default-ish
  threshold (0.1) ignored a 16-unit shift in `accent`. The simulator is
  deterministic, so `tools/shots.mjs` compares at threshold 0 with a 0.05%
  pixel budget. Do not loosen it to make a flaky story pass; fix the story.
- **Runtime crashes look like this in the simulator log:**
  `pkg:/...brs(7,10-20): 'Dot' Operator attempted with invalid BrightScript
  Component or interface reference.`, then `BackTrace:` and finally
  `Finished 'Stroku' execution [EXIT_BRIGHTSCRIPT_CRASH]`. The harness fails
  on these lines. The file names in the backtrace can be wrong (it blamed
  `source/main.brs` for a component's `init`); trust the function names.
- **XML component errors do not stop the emulator.** It logs
  `Error creating XML component X` and renders without X. The harness treats
  that line as a failure.

- The simulator caps at 30 fps and has no texture-memory pressure. A smooth
  animation in the emulator is not proof it is smooth on a low-end Roku.
- The `#display` element is drawn scaled down; screenshots must copy the
  canvas backing store (see `shot()` in `tools/emu.mjs`), not use
  `locator.screenshot()`.
- `brs.execute` immediately after page load can race the engine mounting its
  data volume; `emu.mjs` waits for `brs.execute` to exist plus 500 ms.

- **A page story passes a focus move the TV gets wrong.** Page stories
  (DiscoverPage__Search and others) run without ShellScreen, so the rail is
  not a candidate. On the TV, Up from the first search result picked a rail
  item (8 px overlap with the card's top is inside the "ahead" slack) over
  the right-aligned Clear search chip (fixed by D41: Up and Down never
  enter the rail). Check moves near the rail with a device scenario or a
  ShellScreen story.

## SceneGraph / BrightScript

- **A KShelf focused before its items arrive shows no ring (fixed).** Library
  and Discover search results opened with no ring on the first card until
  the first key. A page's `initialFocus` can name a shelf that is still
  empty (KScene's `focusFirst` does not check `visible`), and Board rebuilds
  a focused row when the network answer's length differs from the cached one. `build()` created
  cards without `focused`, and nothing else ran: an unchanged `focusIndex`
  fires no `onFocusIndex`, and focusing an already focused node changes no
  `focusedChild`. Fix: KShelf sets `focused` on every card it creates, and
  `build()` publishes `focusedItem` itself. KGrid and KList were already
  right (their `build()` calls `onFocusIndex()` directly). A collection must
  draw its focus state on build, never wait for a field change or focus
  event. Story: KShelf__LateItems. Discover also keeps focus on the Clear
  search chip until results arrive (D35).
- **Remote keys do nothing on a Roku but work in the emulator.** Assumed
  cause first: a device may not call a base component's `onKeyEvent` for a
  subclass (brs-engine does). Not proven; the real cause turned out to be
  `focusable` (next entry), but the guard stays because it is cheap. The app ran as `AppScene extends KScene`, so KScene never saw arrow
  keys. Main creates `KScene` directly and lint rule `extends-key-handler`
  forbids extending any component that defines `onKeyEvent`.

- **Arrows do nothing on a TV; debug trace shows `candidates=0`.**
  `node.isSubtype("Group")` is false for a plain `Group` on a Roku (true only
  for derived types), while brs-engine returns true. The focus search skipped
  every plain Group, so nothing inside one was found. Use `kitIsGroup(node)`;
  lint rule `issubtype-group` enforces it. Found with `debug=focus` on the TV.
- **A KListItem subtitle is cut off at about 25 characters.** With a
  `value`, the row gives the value 45% of its width, and the subtitle has
  one line; in the 580 px player menu that leaves about 240 px. Keep hints
  there short, or name remote keys with symbols (`◀▶`, `◀◀▶▶`; Inter has
  them, not `⏪` or `⏩`).

- **Do not rely on the native `focusable` field for kit focus.** brs-engine
  refuses to redeclare it ("Attempt to add duplicate field focusable") and its
  device behavior is unverified; kit targets declare `navigable` (D18).
- **Hairline seam inside a pill or card.** A 9-patch drawn at a fractional
  width or height leaves a gap where the stretch region meets a corner.
  `KBox`/`KImage` round sizes to whole pixels; do the same for any Poster
  showing a `.9.png`.
- **Text measured as 0 px wide (overlapping tabs or labels).** In
  brs-engine `boundingRect()` is 0 for a node under an invisible ancestor;
  screens often fill content while it is hidden. Measure with
  `localBoundingRect()` (lint rule `bounding-rect`).
- **A sized Label measures as its width on devices.** `localBoundingRect()`
  of a Label with `width` set returns that width, not the text extent;
  brs-engine returns the text extent, so goldens cannot catch it. Reset
  `width = 0` before measuring (PlayerScrubber, StreamRow) or measure an
  unsized copy (SubtitleView). Feeding the result back into `width` grows
  the node on every render.
- **`curl -o /dev/null` in Git Bash reports 0 bytes.** It looked like Stroku Server
  sent headers and no body; writing to a real file showed the full body. Write
  test downloads to a file before believing a server is broken.
- **Reserved words make baffling parse errors.** `stop`, `exit`, `next`,
  `run`, `pos`, `step` cannot be identifiers or field names (`m.top.exit = ...`);
  `box` works only as a call, `box(...)`.
  Also, a lib's local variable that shares a name with any function in the
  importing component's scope fails the build (BS1104): prefer specific
  names (`cueStart`, not `start`).
- **A large 9-patch fades toward one edge** (a full-screen scrim dimmed the
  left of the screen twice as much as the right). With a 2 px stretch region,
  bilinear filtering blends in the transparent marker border. `gen` now uses
  an 8 px stretch region (`STRETCH`) and `KBox` draws radius-0 fills as a
  plain Rectangle.
- **Generated node ids collide across component instances.** `m` is per
  component scope, so a per-scope counter yields the same id in every
  instance. Use `GetRandomUUID()` (see `kitAnimate`).
- **A screen cannot focus or measure itself in `init()`.** It is not in the
  scene yet (`m.top.getScene()` is invalid). Build and focus when `active`
  turns true (`KScreen`).
- **Spatial nav jumping to a far-off rail icon instead of the row below.**
  Scoring a very wide candidate (a shelf extends far off screen) by its
  center distance makes it lose. `kitSpatialPick` scores the distance from
  the origin's center to the candidate's extent; keep the regression test.
- **Avoid `continue for` and negative Poster `scale`.** Neither is
  dependable across Roku OS versions; Spatial.bs uses a flag, gradients ship
  one image per direction.

- **9-patch corners are drawn at their native pixel size; they never scale.**
  A pill of height h needs a corner radius of exactly h/2, so `gen` emits a
  shape for every `control` height / 2. A radius not in `shapeRadii`
  renders as the largest generated one that fits (`kitFitRadius`).
- **Reading an associative array from `m.global` copies it on every access.**
  Never store the theme on `m.global`; `kitTheme()` caches per component
  scope in `m`.
- **Comparing `invalid` with a boolean raises a Type Mismatch on Roku
  devices, but brs-engine silently returns false.** The emulator will not
  catch this. Read optional contract fields through `kitIsTrue()` instead of
  `node.focusable = true`.
- **Focus lands on a `KStoryHost` or an `Animation` after navigation.**
  `kitAnimate` adds Animation nodes beside their targets, so the screen and
  overlay layers contain Animations too. KScene finds screens and modals by
  type (`lastGroup`), never by child index.
- **A screen that navigates while activating loses focus.** `navigate` sets
  `active` (which may push another screen) and only focuses the new screen
  if it is still on top. Use `replace=true` for hand-offs like the story host.
- **A positioned helper resets its own translation.** A component that
  offsets itself (the old `KFocusRing`) fights the caller's `translation`.
  Offset an inner child instead and leave `m.top.translation` to the caller.
- **Watched marks written as stored zlib blocks decoded wrong in the old app.**
  Its inflate reset the bit index on a stored block without moving to the
  next byte, so it read the header byte as LEN. `watchedInflate` aligns
  first; the stored-block unit test covers it.
- **The emulator ignores `clippingRect`.** brs-engine declares the field but
  never clips, so goldens show content a device would hide. Do not rely on
  it alone: `KScrollView` hides rows that start above its viewport, which
  matches on both. Check overlap in goldens after any scroll step.
- **`SortBy` with a camelCase key does nothing in brs-cli.** The emulator
  looks the key up case-sensitively against lowercased AA keys, so the array
  stays in insertion order. Use all-lowercase field names as sort keys.
- **Every setting reverted to its default on relaunch (TV only).**
  `prefsAll()` iterated `for each key in prefsDefaults()` and read the
  registry with those keys. Writes used string-literal keys and landed (ECP
  `/query/registry/dev` showed them), and string-literal reads such as the
  Stremio key worked. Inferred cause: on devices the keys iterated from an
  unquoted AA literal come back lowercased (`interfacelanguage`) and
  registry keys are case sensitive; confirmed once
  `settings-language-persists` passes. The unit test passed in brs-cli
  before the fix, so only the TV catches it. `prefsAll()` now walks
  `GetKeyList()`; lint `aa-key-case` flags `for each` over a function
  returning mixed-case literal keys.
- **Fixed sleeps race fetches in stories.** The emulator loads images on the
  render thread, so a task reply can land seconds late and a `sleep` passes
  or fails by luck. Have the component print a `kitReady` marker when the
  async state lands (PreviewPanel prints `preview`) and `wait:` on it.
  BoardPage__Addons pressed Down into add-on rows that did not exist yet
  (D29 shelves appear when their catalog answers); BoardPage now prints
  `addonrows` once every add-on row has answered or failed.
- **`wait:` matches markers by substring.** `wait:board` is satisfied by
  `[emu] boardaddons`, so a new marker that extends an existing one fires the
  old wait early. Pick a name that no other marker starts with or extends.
- **On devices `setFocus(true)` on an ancestor of the focused node does
  nothing.** The emulator moves focus; the TV keeps it on the descendant, so
  a hidden button kept eating keys after the player overlay hid. KScene's
  `focusNode` releases the current node first. Only `device:check` catches
  this class of bug (`player-overlay-keys`).
- **A `navigable` node is a focus leaf.** KScene never looks inside it, so a
  component that is a focus target and also holds focusable children (the
  player) must drop `navigable` while its children should be reachable.
- **The device console replays recent history on connect.** Old `[emu]`
  markers and errors arrive before `launch`; `device.mjs` counts only output
  after it.
- **"Installed" does not mean the TV runs the current build.** Main prints
  `[app] build <sha>-<time>` from `pkg:/build.txt` (written by
  `tools/build.mjs`), and `device.mjs` fails on launch when it differs from
  `out/staging/build.txt`. Rebuild and sideload again on that error.
- **`findNode` searches depth first, through child components.** A KBox's
  internal `fill` poster answered a slider's `findNode("fill")`, so the
  scrubber and slider fills never drew. Kit internals use `kit`-prefixed
  ids, and lint `id-shadowed` flags ids an earlier child already uses.
- **A 9-patch cannot draw smaller than its corners plus stretch.** An 8 px
  bar with radius 4 (16 px patch) rendered as garbage; `kitFitRadius`
  returns 0 below 16 px so thin shapes draw as flat rectangles.
- **Up pressed quickly on the Board landed on Watch instead of the row
  above.** Cause: KScene measured scene rects while KScrollView was still
  animating. The row above and the focused row move together, but Watch is
  fixed, and at rest the row only wins by 9 px, so late in the 320 ms scroll
  Watch looked closer. Fix: scroll containers report `scrollLag()` and KScene
  picks from resting rects (D34). The emulator never hits the window: its key
  ack spaces keys past the end of the scroll (`board-rapid-up` on the TV).
- **Focus requests during a modal used to steal focus from it.** A page that
  opened a dialog and was then focused by the shell lost the dialog's focus.
  KScene now turns focus requests outside the open modal into the modal's
  return target.
- **The emulator cannot show the 720p (HD) case.** `node tools/emu.mjs --mode
  720p` sets the device's display mode, so HD code paths and
  `roDeviceInfo` run, but the scene still renders at the manifest's FHD
  size. How Roku scales an FHD-only app on an HD device (D3), including
  9-patch corners and text, is only visible on hardware: a Roku player with
  Display type set to 720p. Roku TVs cannot switch, so the Hisense only
  covers 1080p. `device:check` prints the UI resolution it ran on.
- **New English strings silently fell back to English in five locales.** 38
  keys added during the rebuild were never translated. Lint `i18n-missing`
  now fails until every locale has every key.
- **A story `wait:` matches markers printed before the step.** After a key
  that reloads the same page (a Discover filter change), use
  `waitnew:<marker>`, which counts only output since the last key.
- **Network answers still reach a closed screen.** KFetch callbacks run after
  Back removed the screen, so a late answer could open the player. Async
  handlers that navigate or focus return early on `kitDetached()`, and
  lookups carry a generation so an older batch is ignored.
- **Hiding a row with `opacity 0` removed it from spatial focus.** KScene
  skips invisible nodes, so Up from Library's second row jumped past the
  first (found on the TV). Scrolled-out rows now set `clipped`, which hides
  their content while the row node stays a focus target.
- **The imported translations had every accent stripped.** All five locales
  now use real orthography (Inter has the glyphs). A diacritics pass must not
  reword: check it by stripping accents and comparing with the old text.
- **Stream order depended on which add-on answered first.** Results were
  appended on arrival, so "the first stream" changed between runs. They are
  now grouped in add-on install order. A device scenario that plays "the
  first stream" also meets owner data (a Resume dialog); `when:focused=`
  handles prompts that may or may not appear.
- **A refused stream ends as `finished` at 0 s, not `error`.** Seen on the TV
  with a Real-Debrid link played twice back to back. The player used to save
  it as watched; a finish under 3 s is now a playback error. The
  `addon-playback` check can still fail this way on the owner's content.
- **A plain (non-story) emulator launch stalls its fetch tasks.** With
  `tools/emu.mjs` and no `story` param, the Board's KFetch tasks start but
  never finish, so `wait:board` times out (dev and release zips alike; the
  TV is fine). Stories are unaffected except for a rare blank Board. Check a
  full launch, including the release build, on the TV
  (`device:check -- --release`).
- **Stremio accounts without a picture report a dead default avatar.** The
  URL is `http://linvo.com/img/...`, which redirects to
  `os.linvo.com/img/avatar.png` and returns 404. KRail falls back to its
  stock icon when the avatar fails to load; stories can test failed loads
  with `https://fixtures.stroku.test/missing/...`. KImage `fallbackUri`
  is device-only: brs-engine reports `failed` but loads nothing set from
  that callback, so no golden covers it.
- **Episode stills 404 for upcoming episodes** (and many anime): Cinemeta
  lists `episodes.metahub.space/.../w780.jpg` before the image exists.
  Episode and calendar rows set the series backdrop as `fallbackUri`.
- **The whole TV rebooted at the start and at the stop of a 4K phone
  stream.** A firmware failure, not a script crash (a script crash only
  exits the channel). `uptime` in `/query/device-info` tells a reboot apart.
  The stream was a large 4K torrent with few seeders that kept stalling, and
  `r2d2_bitmaps` on port 8080 showed the channel at 91.7 of 100.7 MB texture
  memory on the Board. Fixes: backdrops decode at source size, far posters
  are released, and a phone stream slower than its bitrate asks first (D25).
- **metahub backdrops are 1280x720 but decoded at 1920x1080.** A 1920-wide
  KImage sets `loadWidth` to its display size, so each backdrop took 8.4 MB
  instead of 3.7 MB. Full-screen art uses `decodeScale="0.6667"`.
- **Roku reports the wrong duration for some files** (40 min for a 24 min
  anime episode). The real end then looked like a drop and reconnected.
  `playerEndKind` trusts the listed runtime when the duration is well over it.
- **A reconnect resumed at the session's start point, not the drop point.**
  Most likely Roku restarting the dropped stream from the content's
  `playStart` and reporting that position, which replaced the real one.
  PlayerView ignores position jumps back that no seek asked for, and seeks
  back when playing. Not reproduced with logs yet.
- **`Val("24min")` is 0 in brs-engine.** Parse digits by hand
  (`playerLeadingNumber`). `24 * 1024 * 1024 * 1024` overflows Integer;
  use `#` doubles for byte counts.
- **`cachefs:` writes stall tasks in brs-engine.** From the render thread,
  rows fetched after the first `WriteAsciiFile` never answered; from eight
  KFetch tasks at once, writes failed with "An error was suppressed during
  disposal" and some tasks never finished. Either way `wait:board` timed out.
  Cache IO lives in KFetch (`cached: true`), and story runs add the `story`
  debug flag (KScene), which skips the cache and the stream probe, so both
  are checked only on the TV.
- **A 4K HEVC level 6.0 file froze and restarted the TV.** Roku accepted it,
  lagged, then the whole TV hung with the channel idle (2% CPU, flat memory
  in `chanperf`). Level 6.0 is an 8K tier; the 4K decoder is specified to
  5.1. Caught before playback by the stream probe (D26).
- **`EXIT_SYSTEM_KILL` is Roku ending the channel, not a script error.** A
  BrightScript crash logs `EXIT_BRIGHTSCRIPT_CRASH` with a backtrace. Record
  `chanperf -r 1` (port 8080; its lines go to the 8085 console) while
  reproducing to see memory and CPU before the kill.
- **Each channel has its own registry.** The store build (869649) and the
  dev channel keep separate add-ons and sign-in, so a debrid Torrentio set up
  in one is missing in the other. `/query/registry/<id>` (ECP) shows both;
  its values hold debrid keys, so never print them.
- **roByteArray indexes must be integers.** A Double index returns invalid in
  brs-engine (then "Type Mismatch" on `and`); cast with `Int()`.
- **`roFileSystem.Stat()` of a missing file is an empty AA on a Roku**, not
  invalid, so `stat.size` is invalid and `>=` crashed the KFetch task
  (Type Mismatch); the stream screen then waited on "Checking the video
  file" forever. brs-engine never ran it (stories skip the probe). Check
  `stat.size <> invalid`. The probe gives up after 14 s.
- **A failed probe let the 4K file play and froze the TV again.** The probe
  logged nothing on failure, and unreadable files played. It now logs
  `[app] probe: unreadable (status=, bytes=, error)` and stops an unreadable
  4K stream with a warning. Torrentio's quality line is "4k", not "2160p";
  read it through `streamQualityHint`.
- **Double math in the MKV probe kept only Float precision on the TV.** The
  device self-test (`probe=<url>` launch param) showed EBML ids read as
  0x1A45DFA0 and 0x18538060 instead of 0x1A45DFA3 and 0x18538067, so no header
  parsed and every 4K stream got the warning; brs-engine kept full Double
  precision and the unit tests passed. Switching to LongInteger did not help:
  `Int()` and `CInt()` take a Float argument on a Roku, so any id passed
  through them rounds (step 32 at this size). Ids now stay Integer, sizes
  LongInteger, with no `Int`/`CInt` on them. Check device-only arithmetic
  with the self-test.
- **2.0.7 told users their TV cannot play 1080p H.264.** A user's 43" Roku
  TV refused every stream with "H.264 High, level 4.0, 1920x1080 is beyond
  what this TV's decoder handles". `CanDecodeVideo` matches Level against a
  list instead of using it as a ceiling: the owner's Hisense lists only
  `4.1`/`4.2` for H.264 (`3.0` to `5.1` for HEVC), so 3.0, 3.1 and 4.0 come
  back `{result:false, updated:"level", level:[...]}`. It also wants `x.y`
  (`"4"` and `"5"` are refused) and reports one key at a time, level before
  profile (High 10 at 4.0 is refused for the level). Unit tests passed
  because nothing on a device had checked a lower level. Use
  `mediaProbeRefusal` (D37), never a bare `CanDecodeVideo` (the `probe=`
  self-test in Main prints the raw answer on purpose). To ask the TV
  directly, break into the dev channel's debugger (Ctrl-C on port 8085) and
  `? FormatJson(CreateObject("roDeviceInfo").CanDecodeVideo({...}))`, then
  `c`.
- **"malformed data" (code -5) on every stream for one user.** Torrentio
  redirects a `.mkv` Real-Debrid link to an MP4 notice video
  (`failed_access_v3.mp4`) when the account cannot be used, and
  `streamFormat("...mkv")` told Roku to parse it as MKV. Reproduce with
  `node tools/device.mjs --params "contentId=https://torrentio.strem.fun/resolve/realdebrid/X/<40 hex>/null/0/a.mkv,mediaType=movie" --steps "launch,sleep:20000"`.
  A link's extension is a guess; the probe's bytes decide (D38).
- **`npm run package` failed with "Referenced file does not exist:
  pkg:/components/kit/gen/Theme.bs".** Another build or `gen` was running in
  the same checkout and had cleared `gen/`. The same release build passed
  alone a minute later. Run one build at a time per checkout.

- **Stremio refuses the whole library when one `state.watched` is bad.**
  A user saw `LibraryItemsPulledFromAPI - Failed to fetch:
  result[0].state.watched: Not enough components` in Stremio for Windows and
  Web after watching in Stroku. Stremio parses `watched` as
  `{anchor video id}:{anchor length}:{base64 zlib bitfield}` (3+ colon parts)
  and fails the entire `datastoreGet` result on one bad item. Stroku writes
  the bare movie id (`libraryApplyProgress`) and, for series, uses the video
  count as anchor length, which Stremio reads as an offset that shifts every
  bit. Movies must leave `watched` null and set `flaggedWatched`; series
  anchor length is the anchor's index + 1. Fixed in D30, which also repairs
  bad items on library load.
- **Two names for one AA hid a Discover state change.** `m.wanted =
  m.filters` shares the object, so comparing them never differed and the
  story waited forever for `discover`. Copy with `append` when the two must
  diverge.
- **A dropped stale response must not hold a `pending` count.** AddonService
  ignores answers from an older request generation; if each request added
  one to `pending`, a superseded account request left it above 0 and stream
  lookups (which wait for 0) never started. Count one in-flight account
  request with a flag.
- **tools/gen.mjs and other `import.meta.url` guards are Windows-only.** On
  Linux `file:///` + an absolute argv path gives four slashes, so `main()`
  never runs and `npm run gen` exits 0 silently (no `gen/`, build fails on
  `gen/build.txt`). Patch the guard locally or run on Windows.
