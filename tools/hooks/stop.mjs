// Claude Code Stop hook: the fast gate (gen check, format, lint, build, unit
// tests) must be green before the agent stops. A red gate exits 2, which sends
// the failure back to the agent. An unchanged tree that was green is not
// re-run, and a stop already caused by this hook is let through.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

let input = '';
for await (const chunk of process.stdin) input += chunk;
if (JSON.parse(input || '{}').stop_hook_active) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
process.chdir(root);
const git = (args) => spawnSync('git', args, { encoding: 'utf8' }).stdout;
const tree = crypto.createHash('sha1').update(git(['rev-parse', 'HEAD']) + git(['status', '--porcelain']) + git(['diff', 'HEAD'])).digest('hex');
const marker = path.join('.emu', 'last-green');
if (fs.existsSync(marker) && fs.readFileSync(marker, 'utf8') === tree) process.exit(0);

const run = spawnSync('node', ['tools/verify.mjs', '--fast'], { encoding: 'utf8' });
if (run.status === 0) {
    fs.mkdirSync('.emu', { recursive: true });
    fs.writeFileSync(marker, tree);
    process.exit(0);
}
const out = `${run.stdout}\n${run.stderr}`.trim().split('\n').slice(-40).join('\n');
console.error(`verify --fast is red. Fix it before stopping:\n${out}`);
process.exit(2);
