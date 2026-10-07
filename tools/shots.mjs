// Visual goldens (D12, D13). Runs every story's @steps in the emulator in
// fixture mode and compares each shot with tests/golden/<Story>/<shot>.png.
//
//   node tools/shots.mjs                 compare all stories
//   node tools/shots.mjs KButton Board   compare only these stories
//   node tools/shots.mjs --update [...]  accept current output as golden
//
// Failures leave actual.png and diff.png under .emu/shots/<Story>/ beside the
// expected path printed in the report. Run `npm run build` first.
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { runEmu } from './emu.mjs';
import { scanStories } from './scan.mjs';

// The simulator renders deterministically, so pixels are compared exactly
// (pixelmatch still ignores antialiasing). A 0.1 threshold let a visible
// accent color change pass; keep this strict.
const PIXEL_THRESHOLD = Number(process.env.SHOTS_THRESHOLD ?? 0);
const MAX_DIFF_RATIO = 0.0005;

const args = process.argv.slice(2);
const update = args.includes('--update');
const only = args.filter((a) => !a.startsWith('--'));
const stories = scanStories().filter((s) => !s.showcase && (!only.length || only.includes(s.name)));
if (only.length && stories.length !== only.length) {
    console.error(`Unknown story in: ${only.join(', ')}`);
    process.exit(1);
}

let failed = 0;
const goldenRoot = path.join('tests', 'golden');
for (const story of stories) {
    const out = path.join('.emu', 'shots', story.name);
    fs.rmSync(out, { recursive: true, force: true });
    const steps = story.steps.split(',').filter(Boolean);
    const { errors, shots } = await runEmu({ params: { story: story.name }, steps, out, fixtures: true });
    if (errors.length) {
        failed++;
        console.error(`FAIL ${story.name}: ${errors.join(' | ')} (log: ${path.join(out, 'console.log')})`);
        continue;
    }
    const goldenDir = path.join(goldenRoot, story.name);
    const failedBefore = failed;
    for (const shot of shots) {
        const name = path.basename(shot);
        const golden = path.join(goldenDir, name);
        if (update) {
            fs.mkdirSync(goldenDir, { recursive: true });
            fs.copyFileSync(shot, golden);
            continue;
        }
        if (!fs.existsSync(golden)) {
            failed++;
            console.error(`FAIL ${story.name}/${name}: no golden. Review ${shot}, then run \`npm run shots -- --update ${story.name}\`.`);
            continue;
        }
        const a = PNG.sync.read(fs.readFileSync(golden));
        const b = PNG.sync.read(fs.readFileSync(shot));
        const diff = new PNG({ width: a.width, height: a.height });
        const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: PIXEL_THRESHOLD });
        const ratio = n / (a.width * a.height);
        if (ratio > MAX_DIFF_RATIO) {
            failed++;
            const diffFile = shot.replace(/\.png$/, '.diff.png');
            fs.writeFileSync(diffFile, PNG.sync.write(diff));
            console.error(`FAIL ${story.name}/${name}: ${(ratio * 100).toFixed(2)}% differs. expected ${golden}, actual ${shot}, diff ${diffFile}`);
        }
    }
    // Shots the story no longer takes leave stale goldens behind.
    if (fs.existsSync(goldenDir)) {
        const taken = new Set(shots.map((s) => path.basename(s)));
        for (const file of fs.readdirSync(goldenDir)) {
            if (taken.has(file)) continue;
            if (update) fs.rmSync(path.join(goldenDir, file));
            else {
                failed++;
                console.error(`FAIL ${story.name}/${file}: golden has no matching shot; run with --update to remove it.`);
            }
        }
    }
    if (failed === failedBefore) console.log(`${update ? 'updated' : 'ok'} ${story.name} (${shots.length} shots)`);
}

if (!update && fs.existsSync(goldenRoot)) {
    const known = new Set(scanStories().map((s) => s.name));
    for (const dir of fs.readdirSync(goldenRoot)) {
        if (!known.has(dir)) {
            failed++;
            console.error(`FAIL tests/golden/${dir}: no story with that name; delete the folder.`);
        }
    }
}

if (failed) {
    console.error(`shots: ${failed} failure(s)`);
    process.exit(1);
}
