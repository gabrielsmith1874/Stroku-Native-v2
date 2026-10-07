# Agent guide

Stroku 2 is a Roku channel for Stremio add-ons, built on **Kit**: a custom
SceneGraph UI layer (design tokens, generated shapes, spatial focus engine,
router, components) that makes a Roku app look and behave like a modern web
app. AI agents develop it end to end, so everything visual is generated from
code and every rule a script can check is enforced by `npm run verify`.

## Start of every session

1. Read this file, then `docs/status.md` (current state and open work).
2. Before changing an area, read its entries in `docs/decisions.md` and
   `docs/pitfalls.md`. Do not re-decide something already decided; supersede
   it with a new entry if it must change.
3. `npm install` if `node_modules` is missing, then `npm run verify -- --fast`
   for a green baseline. The simulator lives in `../tools/brs-engine`
   (override with `BRS_ENGINE_DIR`).

## End of every session (required)

Documentation is the only memory the next agent has. Before you finish:

- `docs/status.md`: current state, open work, not verified, last session.
- `docs/decisions.md`: a `D<n>` entry for any choice a later agent could
  reasonably make differently. Supersede, never rewrite.
- `docs/pitfalls.md`: every non-obvious trap that cost time, as symptom,
  cause, fix. Add it when you hit it, not at the end.
- `npm run gen` so generated docs match; update this file if commands, layout
  or rules changed.
- Finish with `npm run verify` green, or record exactly what fails in
  `docs/status.md`.

Keep docs short and factual. No session narration.

Claude Code enforces part of this through `.claude/settings.json`:
`tools/hooks/pre-edit.mjs` refuses hand edits to `gen/`, `out/`, goldens,
generated docs and the lockfile, and `tools/hooks/stop.mjs` runs
`verify --fast` before a session stops (skipped when the tree is unchanged
since the last green run). Goldens still need the full `npm run verify`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run verify` | The gate: generated docs fresh, format, lint, build (warnings fail), unit tests, visual goldens. Required before claiming done |
| `npm run verify -- --fast` | Same without goldens, for the inner loop |
| `npm run build` | `gen` + `bsc` validate/transpile + zip to `out/stroku2.zip` |
| `npm run emu -- --params story=KButton --steps "wait:ready,shot:a"` | Run the build in the simulator headlessly; shots and `console.log` go to `.emu/`. Add `--fixtures` for offline fixture data, `debug=focus` in params to log focus moves |
| `npm run shots [-- Story ...]` | Compare stories with `tests/golden/`; `-- --update [Story]` accepts new output after you have looked at it |
| `npm run showcase [-- Story ...]` | Website screenshots: runs the `@showcase` stories with real Cinemeta data for public-domain films (recorded under `.emu/showcase`) and writes WebP files to `../site/img/screens`. Showcase stories have no goldens |
| `npm run test:unit` | BrightScript unit tests in `tests/unit/` (needs a build) |
| `npm run device:check` | Build, sideload, and run `tests/device/scenarios.json` on the real Roku (`ROKU_HOST`; sideload needs `ROKU_PASS` from the owner's environment). `-- --no-install` skips the install |
| `npm run package` | Owner only: signed Channel Store `.pkg` from a clean commit (`docs/release.md`); needs `ROKU_PASS` and `ROKU_SIGN_PASS` in the owner's environment |
| `npm run device -- --params debug=focus --steps "launch,wait:board,key:down,expect:focused=KShelf"` | Drive the installed dev channel over ECP and read its console; no password needed |
| `npm run sideload` | Build and install on the Roku (`ROKU_HOST`, `ROKU_PASS`) |
| `npm run new -- component KName group` | Scaffold a kit component + story (also `story KName`, `screen NameScreen`) |
| `npm run gen` | Regenerate theme, shapes, icons, story registry, and docs |
| `npm run icons` | Vendor icons listed in `design/icons.json` (network) |
| `npm run fmt` | Format all `.bs` files |

## Layout

| Path | Contents |
| --- | --- |
| `design/` | Hand-edited design inputs: `tokens.json`, `icons.json`, `icons/*.svg` |
| `components/kit/` | Kit: `core/` (KScene, KScreen, KFetch, story host), `lib/` (BrightScript helpers), `primitives/`, `controls/`, `collections/`, `cards/` |
| `components/app/` | Stroku screens (`screens/`) and app logic (`lib/`) |
| `components/stories/` | One story per kit component or screen (D12) |
| `tests/unit/` | `test_*` functions run by brs-cli |
| `tests/golden/` | Committed golden screenshots, one folder per story |
| `tests/fixtures/` | Network fixtures for goldens (D13) |
| `tools/` | gen, build, emu, shots, lint, verify, new |
| `docs/` | `decisions.md`, `pitfalls.md`, `status.md`; generated `tokens.md`, `components.md` |

Read `docs/components.md` before building UI; extend the kit rather than
working around it.

## Emulator vs device

The emulator (brs-engine) is fast and drives the goldens, but it is more
lenient than a Roku; `docs/pitfalls.md` lists every known difference. Work
that touches focus, keys, timing, or playback is done only when
`npm run device:check` is green on the TV. Each new difference becomes a lint
rule (see `extends-key-handler`, `issubtype-group`, `native-focusable`) and a
pitfall. Agents never type the developer password; when `ROKU_PASS` is not
set, ask the owner to run the sideload, then use `--no-install`.

## Hard rules

Checked by `npm run verify` (lint rule in brackets):

- App code and stories compose kit components only [raw-node], use color
  tokens [raw-color], and never use system fonts [system-font].
- Focus goes through `kitFocus`/KScene; never call `setFocus` [set-focus].
  Set `focusable` in `init()`, never declare it [declared-focusable].
- Every kit component has `@doc`, documented fields [doc-missing, field-doc]
  and a story or `@covers` entry [story-missing].
- `print` messages start with `[app]`, `[kit]` or `[emu]` [print-tag].
- `.bs` files stay under 400 lines [file-size]. Split by responsibility.
- No device-only traps: never extend a component that defines `onKeyEvent`
  [extends-key-handler], use `kitIsGroup` instead of `isSubtype("Group")`
  [issubtype-group], mark focus targets with `navigable` [native-focusable].
  Screen-level keys go through KScene hooks (`handleBack`, `handleOptions`;
  D21), not a screen `onKeyEvent`.
- Node ids never repeat an id used inside an earlier child component, since
  `findNode` is depth first [id-shadowed]; kit internals use `kit` prefixes.
- bslint (`bslint.json`) runs inside the build; its findings fail the build
  like compiler errors. Unused callFunc parameters are named `_args`.
- Generated docs match their sources [gen --check]; goldens match [shots].

Prose only:

- Never edit generated output: `gen/`, `out/`, `docs/tokens.md`,
  `docs/components.md`. Change the source and run `npm run gen`.
- Accept new goldens only after looking at the images.
- Never modify `../tools/brs-engine` or the old `../Stroku-Native` app.
- Keep secrets (debrid add-on URLs, Stremio auth keys) out of the repo,
  logs, stories, fixtures, and goldens.
- Comments explain why, never what. No em dashes in docs or comments.

## Git

Branches use `feat/`, `fix/`, `refactor/`, `test/`, `docs/`, `chore/`.
Conventional commit messages, short and specific.
