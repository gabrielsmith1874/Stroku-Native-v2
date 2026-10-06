# Release

Stroku 2 replaces the existing Channel Store listing, so its package must be
signed with that channel's developer key. Passwords stay in the owner's
environment; agents never type them.

1. Commit everything and run `npm run verify` (green).
2. Bump `major_version` / `minor_version` / `build_version` in `manifest`
   above the version live in the store, and commit.
3. On the Roku in developer mode, with `ROKU_HOST` set. The passwords come
   from `ROKU_PASS` (developer mode) and `ROKU_SIGN_PASS` (signing key), or
   else from the old app's cache, `%LOCALAPPDATA%Strokuoku-secrets.xml`
   (written by `Stroku-Native/scripts/package-pkg.ps1`, DPAPI-encrypted for
   the owner's Windows user). The previous release package is
   `Stroku-Native/dist/stroku-native.pkg`.

   ```
   npm run package -- --rekey path/to/previous-release.pkg
   ```

   `--rekey` loads the previous release's key onto the device; it is only
   needed once per device (or after a factory reset). Without it the device
   signs with whatever key it already holds.
4. Check the printed Dev ID matches the channel's Dev ID in the Roku developer
   dashboard. A different ID means a different key: the store will reject the
   upload as a new channel.
5. `npm run device:check -- --no-install --release` with the release build
   still installed, then upload `out/release/Stroku-<version>.pkg` in the
   dashboard (Package Upload on the existing channel).

The release build (`bsconfig.release.json`) leaves out the emulator stories
and `KStoryHost`; everything else matches the dev build.
