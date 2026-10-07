// Behavior gate on a real Roku: optionally builds and sideloads, then runs
// every scenario in tests/device/scenarios.json and asserts against the live
// SceneGraph tree and the console. The emulator is lenient in ways devices
// are not (docs/pitfalls.md), so anything touching focus, keys, or playback is
// done only once this passes on the TV.
//
//   npm run device:check                 build, sideload (needs ROKU_PASS), run all
//   npm run device:check -- --no-install run against what is already installed
//   npm run device:check -- board-focus-moves
//
// ROKU_HOST is required. ROKU_PASS comes from the owner's environment
// (`setx ROKU_PASS ...`); agents never type or print it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { runDevice } from './device.mjs';
import { sideload } from './sideload.mjs';

const host = process.env.ROKU_HOST?.trim();
if (!host) {
    console.error('Set ROKU_HOST to the Roku IP address.');
    process.exit(1);
}
const args = process.argv.slice(2);
const install = !args.includes('--no-install');
const only = args.filter((a) => !a.startsWith('--'));

if (install) {
    if (!process.env.ROKU_PASS) {
        console.error('ROKU_PASS is not set. Ask the owner to run `setx ROKU_PASS <password>` once, or use --no-install.');
        process.exit(1);
    }
    const build = spawnSync('node', ['tools/build.mjs'], { stdio: 'inherit' });
    if (build.status !== 0) process.exit(1);
    try {
        console.log(`sideload: ${await sideload({ host, pass: process.env.ROKU_PASS })}`);
    } catch (e) {
        console.error(`sideload: ${e.message}`);
        process.exit(1);
    }
}

// The UI resolution says which layout case a run covers: 1080p, or 720p where
// Roku scales the FHD scene down (D3). The emulator cannot model the latter.
const info = await (await fetch(`http://${host}:8060/query/device-info`)).text();
const field = (name) => info.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1] ?? '?';
console.log(`device: ${field('friendly-model-name')} ${field('model-name')}, OS ${field('software-version')}, UI ${field('ui-resolution')}`);

const { scenarios } = JSON.parse(fs.readFileSync(path.join('tests', 'device', 'scenarios.json'), 'utf8'));
let failed = 0;
for (const s of scenarios.filter((x) => !only.length || only.includes(x.name))) {
    const out = path.join('.emu', 'device', `${s.name}.log`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const { errors, results } = await runDevice({ host, params: s.params ?? {}, steps: s.steps, out, anyBuild: args.includes('--any-build'), release: args.includes('--release') });
    if (errors.length) {
        failed++;
        console.error(`FAIL ${s.name}: ${errors.join(' | ')} (log ${out})`);
    } else {
        console.log(`ok ${s.name} (${results.length} expectations)`);
    }
}
if (failed) {
    console.error(`device:check: ${failed} failure(s)`);
    process.exit(1);
}
console.log('device:check: green');
