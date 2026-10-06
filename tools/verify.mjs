// The gate. Cheapest checks first; stops at the first failure.
//
//   npm run verify            everything, including visual goldens
//   npm run verify -- --fast  skip goldens (inner loop only; never to claim done)
import { spawnSync } from 'node:child_process';

const fast = process.argv.includes('--fast');
const steps = [
    ['generated docs fresh', 'node', ['tools/gen.mjs', '--check']],
    ['format', 'node', ['node_modules/brighterscript-formatter/dist/cli.js', 'components/**/*.bs', 'source/**/*.bs', '--check']],
    ['lint', 'node', ['tools/lint.mjs']],
    ['build (bsc, warnings fail)', 'node', ['tools/build.mjs']],
    ['unit tests', 'node', ['tools/test-unit.mjs']],
];
if (!fast) steps.push(['visual goldens', 'node', ['tools/shots.mjs']]);

for (const [name, cmd, args] of steps) {
    const started = Date.now();
    const res = spawnSync(cmd, args, { stdio: 'inherit' });
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    if (res.status !== 0) {
        console.error(`\nverify: FAILED at "${name}" (${secs}s)`);
        process.exit(1);
    }
    console.log(`verify: ok ${name} (${secs}s)`);
}
console.log(fast ? '\nverify: fast checks green (goldens skipped)' : '\nverify: green');
