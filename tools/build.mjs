// gen + bsc. bsc validates every scope, transpiles to out/staging, and zips
// out/stroku2.zip. Diagnostics of any severity fail the build so warnings
// cannot pile up unseen.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ProgramBuilder } from 'brighterscript';

const gen = spawnSync('node', ['tools/gen.mjs'], { stdio: 'inherit' });
if (gen.status !== 0) process.exit(gen.status ?? 1);

// Build stamp: Main prints it, and device.mjs compares it with
// out/staging/build.txt to catch a TV still running an older sideload.
const git = (args) => spawnSync('git', args, { encoding: 'utf8' }).stdout.trim();
const dirty = git(['status', '--porcelain']) ? '+dirty' : '';
fs.writeFileSync(path.join('gen', 'build.txt'), `${git(['rev-parse', '--short', 'HEAD'])}${dirty}-${Date.now().toString(36)}\n`);

const builder = new ProgramBuilder();
await builder.run({ project: 'bsconfig.json', retainStagingDir: true, logLevel: 'error' });
// The builder already printed each diagnostic.
if (builder.getDiagnostics().length) process.exit(1);
console.log('build: out/stroku2.zip');
