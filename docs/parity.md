# Parity reference: Stroku-Native v0.1

What the original app (`../Stroku-Native`, commit `76b9fc7`) does, so Stroku 2
can match it. Behavior here is a requirement unless `docs/decisions.md` says
otherwise. Line references are to the old repo (`MS` = `components/MainScene.brs`,
`VP` = `components/StrokuVideoPlayer.brs`, `MAIN` = `source/main.brs`).
The checklist at the end tracks progress; tick items only when they have a
story and goldens.

Facts that are easy to get wrong:

- There is no movie details screen. Selecting a movie goes straight to the
  stream lookup; details live in the preview panel behind Board, Library and
  Discover, the series header, and the no-streams screen.
- There are no default installed add-ons. Cinemeta, Kitsu, the YouTube channel
  add-on and Public Domain Movies are called through fixed URLs. Installed
  add-ons are used only for `stream` and `subtitles`. Stroku 2 differs (D29):
  account add-ons, add-on catalogs and meta, no YouTube row or search.
- Discover shows only its first result row and never paginates.

## 0. Plumbing

HTTP: headers `Accept: application/json`, `User-Agent: Stroku/0.1 Roku`;
POST adds `Content-Type: application/json`. CA bundle, retain body on error,
encodings on. Every `|` in a URL becomes `%7C` before the request; the
registry keeps the original. Timeouts: 15 s default, 45 s stream lookups,
20 s subtitle files. Error strings show only the host, never the full URL:
"The Roku could not start the addon request.", "The addon request timed out
after N seconds. (host)", "HTTP {code}[: reason] (host)", "The addon returned
an empty HTTP {code} response.", "The addon returned invalid JSON with HTTP
{code}." Stale stream/subtitle responses (not for the active lookup) are
dropped.

Status overlay: one shared message with optional spinner; Back hides a
message without spinner.

Registry section `Stroku`:

| Key | Values | Default |
| --- | --- | --- |
| `addonManifestUrls` | JSON array of manifest URLs | empty |
| `stremioAuthKey` | string | none |
| `interfaceLanguage` | English, Spanish, French, German, Italian, Portuguese | English |
| `uiScalePercent` | 70 to 110 | 100 |
| `blurUnwatchedEpisodes` | true / false | true |
| `defaultSubtitleLanguage` | English, Spanish, French, German, Italian, Portuguese, None | English |
| `subtitleDefaultMode` | Default language / Last selected | Default language |
| `lastSubtitleSelection` | off or a language name | off |
| `subtitleOutlineColor` | White, Black, Yellow, Cyan, Green | Black |
| `defaultAudioTrack` | English, Original, Spanish, French, German, Any | English |
| `subtitleRenderMode` | Below video / Native | Below video |
| `subtitleFont` | Default, Sans Serif Proportional, Serif Proportional, Casual, Small Caps | Default |
| `subtitleTextSize` | Small, Medium, Large | Medium |
| `subtitleTextColor` | White, Yellow, Cyan, Green, Black | White |
| `subtitleBackdropOpacity` | Off, 25%, 50%, 75%, 100% | 75% |
| `subtitlePosition` | Bottom bar, Low, Higher | Bottom bar |
| `subtitlesEnabledByDefault` | true / false | false |
| `subtitleSyncOffsets` | JSON `{contentKey: seconds}`; key is movie id or series id; 0 deletes | {} |

Manifest: title Stroku, `requires_mkv=1`, `supports_deep_linking=1`,
`supports_media_types=movie,episode,series`, splash `#0F0F23`.

## 1. Navigation

Launch: create scene, start phone setup server (section 7), show its address.
Deep link: only `args.contentId` starting with `http` plays as "External
stream"; `mediaType` ignored; no handling while running.

Start-up: load add-on URLs and fetch each manifest; load preferences; set
language; load account (if auth key: fetch library and user); fetch Board.

Screens: shell with rail and tabs (Board, Discover, Library, Calendar,
Addons, Settings); episode loading; series episodes; stream picker or error
panel; no-streams screen; UI scale slider; support panel; player. Dialogs:
search, add-on URL, add-on search, add-on details, installed add-on, share
add-on, Discover filters, quick actions, subtitle settings, settings links,
connect Stremio, resume playback, stop playing, exit.

Rail: account picture at top (Stremio avatar, else stock icon), then
`search, board, discover, library, calendar, addons, support, settings`,
icons only. OK on Search opens search; Support opens the support panel; the
current tab moves focus into content; another tab switches tab with focus
kept on the rail. Ignore a second activation within 250 ms. Right from rail
goes to content; Left from content goes to rail. Content refreshes do not
steal focus from the rail.

Back, in priority order: open dialog handles it; support panel closes (focus
returns to its opener); UI scale slider reverts; status without spinner
hides; active stream lookup cancels; queued lookup drops; subtitle lookup
cancels back to the picker; player handles its own (section 5); picker or
episode loading returns to tab or episode screen; no-streams returns to
episodes or tab; episodes returns to tab; a poster row on Board or Library
moves to Watch (Stroku 2; the preview keeps that title); non-Board tab goes
to Board; Board asks "Exit Stroku?" (Exit / Stay).

`*` (options): poster focused on Board/Library/Discover toggles it in the
library (signed out starts linking); episodes or stream picker toggles the
title; no-streams opens add-on URL dialog; Discover without poster opens
filters; Addons opens add-on URL dialog; Settings Player tab opens subtitle
settings; elsewhere the quick actions dialog. UI scale slider: reset to 100.

Selecting: series goes to episodes; anything else to stream lookup with its
`type`; See All opens Discover with preset filters; a series meta without
`videos` falls back to a movie stream lookup; Calendar episode opens the
series. After playback: back to the picker on the same stream, or the tab.

## 2. Tabs

### Board

Eight rows, each loaded independently:

| Row | URL |
| --- | --- |
| Popular - Movie | `https://cinemeta-catalogs.strem.io/top/catalog/movie/top.json` |
| Popular - Series | `https://cinemeta-catalogs.strem.io/top/catalog/series/top.json` |
| Anime - Trending | `https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-trending.json` |
| Anime - Most Popular | `https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-popular.json` |
| Featured - Movie | `https://cinemeta-catalogs.strem.io/top/catalog/movie/imdbRating.json` |
| Featured - Series | `https://cinemeta-catalogs.strem.io/top/catalog/series/imdbRating.json` |
| YouTube - Channel | `https://v3-channels.strem.io/catalog/channel/top.json` |
| Public Domain Movies - Movie | `https://caching.stremio.net/publicdomainmovies.now.sh/catalog/movie/publicdomainmovies.json` |

Response `metas[]` fields used: id, name, type, poster, background,
description, runtime, releaseInfo or year, imdbRating, genres or genre, cast.
Each row ends with a "See All" card ("Open this catalog in Discover") that
presets Discover: rows 1, 5 series; 2, 3 anime; 6 channel; else movie;
rows 4, 5 Featured, else Popular; genre none. A failed row shows the error
and stays empty.

Poster card: 2:3 poster, two-line title, bookmark badge when in the library,
progress bar when 0 < progress < 0.9 (`state.timeOffset/state.duration`).

Preview panel (Board, Library, Discover): backdrop (`background`, else
`poster`) loads after focus rests 0.35 s and fades in; title; runtime and
year; IMDb rating with yellow pill; up to 2 genres; description (4 lines);
first 3 cast; hint for `*` (Add to Library / Remove / Connect Stremio). If
`description` or `imdbRating` is missing, fetch the meta once per title per
session and apply only if still focused. Discover uses a compact panel.

### Discover

Filters: Type `movie, series, anime, channel`; Catalog `Popular, Featured,
New`; Genre `None, Action, Adventure, Animation, Biography, Comedy, Crime,
Drama, Fantasy, Horror, Mystery, Romance, Sci-Fi, Thriller`. Channel and
anime force genre None. URLs:

- channel: `https://v3-channels.strem.io/catalog/channel/top.json`
- anime: `https://anime-kitsu.strem.fun/catalog/anime/{kitsu-anime-popular | kitsu-anime-rating (Featured) | kitsu-anime-airing (New)}.json`
- movie/series: `https://cinemeta-catalogs.strem.io/top/catalog/{type}/{top | imdbRating | year}[/genre={Genre}].json`

Row title "{Type} - {Catalog}[ - {Genre}]". Changing a filter refetches.
7-column grid. No pagination.

### Search

Keyboard "Search or paste link"; empty query: "Enter a title to search for."
Routing: `magnet:` shows "Magnet links need an add-on..."; `tvdb:` shows
"TVDB IDs need an installed metadata add-on..."; `https://.../manifest.json`
installs the add-on; other `http(s)://` plays directly as "External stream";
IMDb id (`tt` + digits) fetches `https://v3-cinemeta.strem.io/meta/{movie,series}/{id}.json`
("Resolving IMDb ID..."); anything else fetches
`https://v3-cinemeta.strem.io/catalog/{movie,series}/top/search={q}.json`
and `https://v3-channels.strem.io/catalog/channel/top/search={q}.json`
("Searching catalogs..."). Results open in Discover titled "Results for {q}";
a failed provider leaves only its row empty.

### Library

Signed out: "Library is only available for logged in users", "Access your
favorite movies and TV shows anytime, anywhere", "Recommendations tailored
to your viewing history", Log in.
Signed in: row "Library" (not removed, not temp) and row "Previously
Watched" (not removed, with `state.lastWatched`, `timeOffset > 0` or
`timesWatched > 0`), both newest first by `state.lastWatched` else `_mtime`.
Empty: "Your Stremio library and watch history are empty."; else
"{n} saved item(s)  {m} watched item(s)".

### Calendar

Signed out: "Calendar is only available for logged in users", "Never miss an
episode again", "Schedule your personal watching calendar", Log in.
Signed in: for each library series fetch its meta (max 24 per session, 4 in
flight); each `videos[]` entry with `released` becomes `{date (first 10
chars), series, episode}`. Show up to 12 upcoming (soonest first) and 12
recent (newest first) against today's UTC date. Card: date chip (day, short
month; today highlighted), thumbnail (`thumbnail` else series poster), series,
title, "S{s}E{e}  {date}  {Today|Upcoming|Aired}". Detail panel: thumbnail,
status and date, title, series and SxEy, description (`overview` else
`description`). OK opens the series. Empty states: no series; loading;
no dated episodes. Footer: "{n} dated episode(s) from your Stremio library."

### Addons

Toolbar: Installed, All, + Add addon, Search addons, Reload addons.
Installed list: loaded manifests; empty: "No installed add-ons yet. Use + Add
addon to install a manifest URL."
All list: built-ins (Cinemeta 3.0.14 `https://v3-cinemeta.strem.io/manifest.json`,
YouTube 1.30.7 `https://v3-channels.strem.io/manifest.json`, WatchHub 1.15.0
`https://watchhub.strem.io/manifest.json`, Public Domain Movies 1.0.0
`https://caching.stremio.net/publicdomainmovies.now.sh/manifest.json`,
OpenSubtitles v3 1.0.0 `https://opensubtitles-v3.strem.io/manifest.json`,
Local Files 1.10.0 with no URL), then `https://api.strem.io/addonscollection.json`
(`[{transportUrl, manifest}]`, keep 80, show 25 unless searching).
Card: logo or initial tile, name, "v.{version}", types joined " & ",
description, INSTALLED or INSTALL badge. Detail: name, version and types,
description, host only of source URL.
Installed add-on: Share / Uninstall (no confirmation; "{name} was removed.")
/ Done. Share shows the full URL unless it looks private (contains token,
apikey, api_key, password, secret, rdkey, premiumize, realdebrid, alldebrid,
or 20+ consecutive alphanumerics after the scheme); then only the host and
"Only share private addon URLs with people you trust."
Catalog add-on: Install / Done. Search: lowercase substring of
"name types description". Reload: refetch all stored URLs.
Add by URL: must start `https://` and end `/manifest.json` ("Enter a complete
HTTPS URL ending in /manifest.json."). Verify: GET manifest; valid when it
has non-empty `id`, `name`, and a resource (string or `{name}`) `stream` or
`subtitles` ("This manifest provides no stream or subtitle resource, so
Stroku cannot use it."). Add-on = `{url, baseUrl: url minus /manifest.json,
manifest}`; de-duplicate by `manifest.id`; save; "{name} was added and
verified." At start-up, failed manifests are skipped for the session but
kept in the registry.

### Settings

Tabs General, Interface, Player; headers skipped; detail panel shows help.

General: Stremio account (Not connected: Log in / Connected), Refresh
library, Disconnect (no confirmation; "Stremio account disconnected."),
App version, Channel build (+ "Development" when dev), Contact support
(gabrielsmith1874@gmail.com, https://github.com/gabrielsmith1874/Stroku-Native/issues),
Source code (https://github.com/gabrielsmith1874/Stroku-Native), Terms
(https://www.stremio.com/tos), Privacy (https://www.stremio.com/privacy),
Support Stroku.

Interface: UI language (6, each in its own name), UI scale slider (70 to 110
step 5, live, `*` resets, OK saves, Back reverts), Display info, Blur
unwatched episode images (On).

Player: Default subtitle language, text size / color / background (open the
subtitle dialog), outline color, default audio track.

Subtitle settings: default choice (Default language / Last selected), enable
by default, preset (Below video / Native), position, font, size, color,
backdrop.

Quick actions: signed out Connect Stremio, Add add-on (n installed), Subtitle
settings; signed in Refresh library, Disconnect, Add add-on, Subtitle
settings.

## 3. Series

Meta URL: `https://anime-kitsu.strem.fun/meta/{type}/{id}.json` for `kitsu:`
ids, else `https://v3-cinemeta.strem.io/meta/{type}/{id}.json`. Loading
"Loading episodes for {name}"; errors "Could not load episodes. {err}" or
"No episodes were returned."
Header: background, name, info line (runtime | releaseInfo | IMDb rating |
genres), description (3 lines). Seasons from `video.season`, ascending;
0 = "Specials"; start at Season 1. Episode card: thumbnail, number, check
when watched, title (`name` else `title`), air date (localized), description
(`overview` else `description`), progress for `state.video_id`, dimmed
thumbnail when unwatched and blur is on.
Watched marks: library `state.watched` = `"{sid}:{season}:{episode}:{N}:{base64(zlib(bitfield))}"`;
bit i (LSB first) = index in `meta.videos`. Returning restores season and
episode; after playback the list refreshes.

## 4. Streams

Wait for add-on manifests ("Loading installed stream add-ons..."). An add-on
matches when a `stream` resource (string or object) applies to the type
(manifest `types`, case-insensitive) and the id matches `idPrefixes` when
present (also per-resource `types`/`idPrefixes`). None: "No installed add-on
can provide a playable stream for this title. Press * to add or configure a
stream add-on, then try again."
GET `{baseUrl}/stream/{type}/{id}.json` for all matching add-ons in parallel
(45 s; id is the video id for episodes). Keep only streams with a non-empty
`url`; count `infoHash`-only results. Order: arrival, then add-on order.
Empty: "The installed add-ons returned no direct playable streams." plus
" They returned {n} raw torrent result(s), but Roku cannot play torrents
without a direct URL."; all failed: "No add-on returned a direct playable
stream. {last error}". Picker title "Choose a stream ({n})".
Card: title (first line of `title` else `name`), badge (leading `[...]` of
name), add-on name, quality (last line of multi-line name; else 2160p/4k,
1080p, 720p, 480p from title; else name; else Direct), seeds (after 👤 or
`seeds:`), size (after 💾 or a GB/MB token), tracker (after ⚙ or
`tracker:`/`provider:`).
Subtitles: GET `{baseUrl}/subtitles/{type}/{id}.json` (15 s) for matching
add-ons; keep entries with `url`; errors ignored; Back cancels.
Playback headers: `behaviorHints.proxyHeaders.request` via
`Video.SetHeaders` (always called). Format from extension: m3u8 hls, mpd
dash, mkv, mp4/m4v mp4.

## 5. Player

Resume dialog when `state.video_id` matches and 10 s < offset < 0.9 x
duration: "Do you want to resume playing from {time}?" Resume / Start over.
Subtitle tracks labelled "{Language} {n}[ | {addon}]".
Overlay: vignette, title, progress bar, "pos / dur"; buttons Play/Pause,
Next episode; Subtitles, Speed, Audio. Disabled buttons dimmed and skipped.
Auto-hide after 5 s; stays while paused.
Keys: Play toggles; Replay -10 s and Rewind -30 s enter scrub mode;
Fast-forward seeks +30 s immediately. Hidden overlay: Left/Right scrub
-/+10; OK/Up/Down show overlay; Back asks "Stop playing?" (Stop / Keep
Watching). Scrub: Left/Right -/+10, OK seeks and stays, Up/Down leave
without seeking, Back leaves and hides; preview shows "{t} ahead/back" and
"pos / dur".
Speed: 0.5, 1.0, 1.25, 1.5, 2.0 (only if `playbackSpeed` exists; not saved).
Audio: tracks from `availableAudioTracks`; default picks by preference
(Any none; Original track 0; else label contains name).
Subtitles menu: Off plus tracks; Left/Right sync -/+0.5 s (limit 30 s),
Replay resets; selection and sync are saved (sync per title).
Auto subtitles: "Last selected" re-picks that language; "Default language"
picks it when enabled by default (aliases: name, ISO 639-1/2, native);
no match falls back to track 0.
Drawing: "Below video" downloads SRT (20 s), parses cues (HH:MM:SS,mmm or
.mmm; strips tags; decodes &amp; &lt; &gt; &quot;), draws up to 3 lines with
size, color, outline (8 offsets of 2 px), font approximation, backdrop
(Off 00, 25% 40, 50% 80, 75% BF, 100% FF) and position (bottom at 1042, 995,
900). "Native" uses Roku captions.
Next episode: next video in season order; stops, looks up streams, picks the
same index, subtitles, may resume. No autoplay at the end (Stroku 2: D31).
Progress: saved on position changes of 30 s or more, on stop, finish, and
next episode (section 6). Errors: "The Roku could not play this file. Try
another release or codec."

## 6. Stremio account

Pairing: GET `https://link.stremio.com/api/v2/create?type=Create` →
`{result:{code, link}}`; dialog with link and code; poll
`https://link.stremio.com/api/v2/read?type=Read&code={code}` every 3 s
until `result.authKey` or Cancel; save `stremioAuthKey`; "Stremio connected.
Loading your library..." Errors: "Stremio could not create a sign-in code.",
"Stremio returned an incomplete sign-in code.", "Stremio sign-in could not
be started: {err}".
Profile: POST `https://api.strem.io/api/getUser` `{authKey}` →
`result.avatar` on the rail.
Library: POST `https://api.strem.io/api/datastoreGet`
`{authKey, collection:"libraryItem", ids:[], all:true}` → `result[]` by
`_id`. Errors: "Stremio rejected the library request. Reconnect your account
from settings." / "The Stremio library request failed: {err}".
Add/remove: POST `https://api.strem.io/api/datastorePut`
`{authKey, collection:"libraryItem", changes:[item]}`. Existing item: full
item with `removed`, `temp:false`, `_mtime`. New item:
`{_id, name, type, poster, posterShape:"poster", removed, temp:false, _ctime, _mtime,
state:{lastWatched:null, timeWatched:0, timeOffset:0, overallTimeWatched:0, timesWatched:0,
flaggedWatched:0, duration:0, video_id:null, watched:null, noNotif:false},
behaviorHints:{defaultVideoId:null, featuredVideoId:null, hasScheduledVideos:false}}`.
Then refetch the library.
Progress: item key is movie id or series id; unknown titles become
`temp:true`. Set `state.lastWatched`, `video_id`, `duration` (ms); finished
(or > 0.9) resets `timeOffset` and marks watched (movie: `watched=id`,
`timesWatched+1`; series: set bit and re-encode with an uncompressed zlib
stream and Adler-32); otherwise `timeOffset` in ms. `datastorePut`, result
only logged.

## 7. Phone setup server

`roStreamSocket` on port 8324 (first non-loopback IPv4). Any GET returns the
setup page (form posting `manifest`); POST validates the URL (400 "A manifest
URL is required." / "Enter a complete HTTPS URL ending in /manifest.json.")
and sends it to the scene for verification ("Verifying add-on received from
your phone..."); other methods 405. Shown on screen as "Phone setup:
http://{ip}:8324" or "Phone setup unavailable."

## 8. Localization

English, Spanish, French, German, Italian, Portuguese; about 360 keys each;
English fallback, then the key. Settings are stored in canonical English.
Add-on content is never translated. The old app left many strings English
only; Stroku 2 should localize every UI string.

## 9. Other

Support panel: "Support Stroku", QR for `https://buymeacoffee.com/gabrielsmith`,
"buymeacoffee.com/gabrielsmith", "Scan this code with your phone camera";
OK or Back closes (ignore OK within 400 ms of opening).
UI scale: manual 70 to 110% on top of the automatic fit.

## Deliberate differences in Stroku 2

Decided changes, not gaps; audits should not flag them.

- Search results show as Movies / Series / Channels rows, not one grid.
- Search results have a Clear search chip, and Back inside them returns to
  the filters and grid (D35); the old app dropped them only on a filter change.
- Discover filters are chips with dropdown menus; there is no separate
  filters dialog, and * away from a poster moves focus to the chips.
- Player tab style rows (text size, color, background, outline) open a
  picker directly instead of the subtitle dialog; * still opens the dialog.
- Board row titles read "Popular movies" rather than "Popular - Movie";
  genre "None" reads "Any". Genre names are Cinemeta values, not translated.
- The fetched-details cache is per preview panel (Board, Library,
  Discover), so a title can be fetched once per panel per session.
- User-Agent is `Stroku/2.0 Roku`.

## Checklist

Ticked items have a story and goldens. Player items are verified in the
emulator for layout and flow only; playback, audio, speed, and subtitles on
real streams still need `device:check` on the TV (see docs/status.md).

Launch and shell
- [x] Deep link `contentId` http(s) plays as External stream
- [x] Phone setup server on 8324 with form, POST install, error pages; address shown
- [x] Rail: Search, Board, Discover, Library, Calendar, Addons, Support, Settings; account avatar
- [x] Rail/content focus rules; refreshes do not steal rail focus
- [x] Back: tab to Board; Board asks to exit
- [x] Status/toast with optional spinner

Board
- [x] Eight catalog rows with See All cards
- [x] Poster library badge and progress bar
- [x] Preview panel bound to focus (delayed backdrop, rating pill, genres, description, cast, `*` hint)
- [x] Missing details fetched once per title

Discover and search
- [x] Type / Catalog / Genre filters with refetch
- [x] 7-column grid
- [x] Search: titles, IMDb id, direct link playback, manifest install, magnet/tvdb messages
- [x] Results in Discover ("Results for {q}")
- [x] Clear search chip and Back from results restore the filters (D35)

Library and calendar
- [x] Library signed-out state with Log in
- [x] Library rows (saved, previously watched), sorted
- [x] `*` toggles library everywhere it applies
- [x] Calendar signed-out state
- [x] Calendar upcoming/recent with detail panel; OK opens series

Addons
- [x] Toolbar (Installed, All, Add, Search, Reload)
- [x] Add-on cards and detail panel
- [x] Built-ins + remote collection
- [x] Install / Share (private URL protection) / Uninstall
- [x] Local search filter
- [x] Add by URL with validation, verification, de-duplication
- [x] Persisted URLs reloaded at start-up

Settings
- [x] Tabs, headers, detail panel
- [x] General rows (account, refresh, disconnect, version, build, links, support)
- [x] Interface rows (language, UI scale slider, display, blur)
- [x] Player rows (subtitle language, style rows, outline, audio)
- [x] Subtitle settings dialog
- [x] Quick actions dialog

Series and streams
- [x] Episode screen header, season tabs (Specials), episode cards
- [x] Watched bitfield decode
- [x] Restore season/episode after streams or playback
- [x] Series without videos falls back to movie lookup
- [x] Stream lookup (matching, 45 s, stale guard, Back cancels, waits for add-ons)
- [x] Direct-URL filter with torrent count
- [x] No-streams screen
- [x] Stream picker cards (badge, add-on, quality, title, seeds, size, tracker)
- [x] Subtitle lookup before playback

Player
- [x] Proxy headers and stream format
- [x] Resume dialog
- [x] Overlay with auto-hide and buttons
- [x] Scrubbing with preview
- [x] Speed menu
- [x] Audio menu and default track
- [x] Subtitle menu with sync and persistence
- [x] Automatic subtitle choice
- [x] Custom SRT rendering with style settings; Native mode
- [x] Next episode
- [x] Stop confirmation, error message, return target

Account
- [x] Link flow with polling and Cancel
- [x] Auth key storage and avatar
- [x] Library read
- [x] Library add/remove
- [x] Progress sync and watched marks
- [x] Disconnect

Other
- [x] Support panel with QR
- [x] Six languages with English fallback
- [x] Manual UI scale
- [x] All preferences persisted in registry section `Stroku`
