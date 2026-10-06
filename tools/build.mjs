// gen + bsc. bsc validates every scope, transpiles to out/staging, and zips
// out/stroku2.zip. Diagnostics of any severity fail the build so warnings
// cannot pile up unseen.
import { spawnSync } from 'node:child_process';
import { ProgramBuilder } from 'brighterscript';

const gen = spawnSync('node', ['tools/gen.mjs'], { stdio: 'inherit' });
if (gen.status !== 0) process.exit(gen.status ?? 1);

const builder = new ProgramBuilder();
await builder.run({ project: 'bsconfig.json', retainStagingDir: true, logLevel: 'error' });
// The builder already printed each diagnostic.
if (builder.getDiagnostics().length) process.exit(1);
console.log('build: out/stroku2.zip');
