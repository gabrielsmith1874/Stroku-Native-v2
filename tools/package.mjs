// Builds the signed Channel Store package (out/release/Stroku-<version>.pkg).
//
//   ROKU_HOST=10.0.0.241 npm run package [-- --rekey path/to/previous.pkg]
//
// Passwords: ROKU_PASS (developer mode) and ROKU_SIGN_PASS (signing key) from
// the environment, else the old app's encrypted cache (see cachedSecrets).
//
// A Roku signs packages with the developer key it holds. To update the
// existing Channel Store listing, that must be the key of the previous
// release: `--rekey` loads it from the last .pkg uploaded for the channel
// (its password is the same ROKU_SIGN_PASS). Both passwords are read from the
// environment only; agents never type them (AGENTS.md).
//
// Steps: release build (no emulator stories), optional rekey, sideload,
// package on the device, download the .pkg (and keep the signed zip beside
// it as Stroku-<version>.zip), print its Dev ID.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { rokuRequest, sideload } from './sideload.mjs';

// The old app's scripts/package-pkg.ps1 cached both passwords DPAPI-encrypted
// for the Windows user in %LOCALAPPDATA%\Stroku\roku-secrets.xml; reuse them
// when the environment has none. Values stay in this process, never printed.
function cachedSecrets() {
    const file = path.join(process.env.LOCALAPPDATA ?? '', 'Stroku', 'roku-secrets.xml');
    if (process.platform !== 'win32' || !fs.existsSync(file)) return {};
    const ps = [
        `$c = Import-Clixml -LiteralPath '${file.replace(/'/g, "''")}'`,
        `$o = @{}`,
        `foreach ($k in $c.Keys) { $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($c[$k]); $o[$k] = [Runtime.InteropServices.Marshal]::PtrToStringAuto($b); [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }`,
        `$o | ConvertTo-Json -Compress`,
    ].join('; ');
    const run = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8' });
    try {
        return JSON.parse(run.stdout || '{}');
    } catch {
        return {};
    }
}
const cache = process.env.ROKU_PASS && process.env.ROKU_SIGN_PASS ? {} : cachedSecrets();
// cmd's `set X=v && ...` keeps the space before &&.
const host = (process.env.ROKU_HOST ?? process.env.ROKU_IP)?.trim();
const pass = process.env.ROKU_PASS ?? process.env.ROKU_DEV_PASSWORD ?? cache.ROKU_DEV_PASSWORD;
const signPass = process.env.ROKU_SIGN_PASS ?? process.env.ROKU_SIGNING_PASSWORD ?? cache.ROKU_SIGNING_PASSWORD;
const args = process.argv.slice(2);
const rekey = args.includes('--rekey') ? args[args.indexOf('--rekey') + 1] : null;
if (!host || !pass || !signPass) {
    console.error('Set ROKU_HOST, and ROKU_PASS / ROKU_SIGN_PASS unless the old app cached them in %LOCALAPPDATA%\\Stroku\\roku-secrets.xml.');
    process.exit(1);
}

const manifest = fs.readFileSync('manifest', 'utf8');
const field = (k) => manifest.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1].trim();
const version = `${field('major_version')}.${field('minor_version')}.${field('build_version')}`;
const dirty = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).stdout.trim();
if (dirty) {
    console.error('The working tree has uncommitted changes; a release must come from a commit.');
    process.exit(1);
}

const step = (label) => console.log(`\n== ${label}`);
step(`release build ${version}`);
if (spawnSync('node', ['tools/build.mjs', '--release'], { stdio: 'inherit' }).status !== 0) process.exit(1);
const zip = path.join('out', 'release', 'stroku2.zip');

// The device reports errors in red text inside an HTML page.
const reason = (text) => text.match(/<font color="red">([^<]*)<\/font>/i)?.[1] ?? text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300);
const ok = (text, re, what) => {
    if (!re.test(text)) throw new Error(`${what} failed: ${reason(text)}`);
};

try {
    if (rekey) {
        step(`rekey with ${rekey}`);
        const form = () => {
            const f = new FormData();
            f.append('mysubmit', 'Rekey');
            f.append('passwd', signPass);
            f.append('archive', new Blob([fs.readFileSync(rekey)]), path.basename(rekey));
            return f;
        };
        const text = await (await rokuRequest({ host, pass, path: '/plugin_inspect', form })).text();
        ok(text, /Success/i, 'Rekey');
        console.log('device now holds the previous release key');
    }

    step('sideload');
    console.log(await sideload({ host, pass, zip }));

    step('package on the device');
    const form = () => {
        const f = new FormData();
        f.append('mysubmit', 'Package');
        f.append('app_name', `Stroku/${version}`);
        f.append('passwd', signPass);
        f.append('pkg_time', String(Date.now()));
        return f;
    };
    const text = await (await rokuRequest({ host, pass, path: '/plugin_package', form })).text();
    const pkgPath = text.match(/pkgs\/+([\w.-]+\.pkg)/)?.[1];
    if (!pkgPath) throw new Error(`Packaging failed: ${reason(text)}`);

    const res = await rokuRequest({ host, pass, method: 'GET', path: `/pkgs/${pkgPath}` });
    if (res.status !== 200) throw new Error(`Download failed: HTTP ${res.status}`);
    const out = path.join('out', 'release', `Stroku-${version}.pkg`);
    fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
    // The exact zip that was signed, for sideloading or inspecting the release.
    fs.copyFileSync(zip, path.join('out', 'release', `Stroku-${version}.zip`));

    // The Dev ID must match the one the Channel Store shows for the channel.
    const inspect = await (await rokuRequest({ host, pass, method: 'GET', path: '/plugin_package' })).text();
    const devId = inspect.match(/Dev ID:?\s*(?:<[^>]+>\s*)*([0-9a-f]{40})/i)?.[1] ?? '(see Utilities on the device web page)';
    console.log(`\npackage: ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)\nDev ID:  ${devId}`);
} catch (e) {
    console.error(e.message);
    process.exit(1);
}
