// Runs tests/unit/*.test.brs headlessly with brs-cli against the transpiled kit
// libraries in out/staging (run `npm run build` first; `npm run test:unit` does).
//
// A test is any `function test_<name>() as string` returning "" on pass or a
// failure message. The runner generates Main() per file, so tests never need
// boilerplate.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BRS_ENGINE_DIR } from './paths.mjs';
import { walk } from './scan.mjs';

const CLI = path.join(BRS_ENGINE_DIR, 'packages', 'node', 'bin', 'brs.cli.js');
// Pure libraries only: kit/lib and app/lib.
const LIBS = [
    ...walk(path.join('out', 'staging', 'components', 'kit', 'lib'), '.brs'),
    ...walk(path.join('out', 'staging', 'components', 'kit', 'gen'), '.brs'),
    ...walk(path.join('out', 'staging', 'components', 'app', 'lib'), '.brs'),
    ...walk(path.join('out', 'staging', 'source', 'setup'), '.brs').filter((f) => f.endsWith('SetupHttp.brs')),
];
const WORK = path.join('.emu', 'unit');

const ASSERT = `
function assertEqual(actual, expected, label as string) as string
    sameKind = type(actual) = type(expected) or (isNumber(actual) and isNumber(expected)) or (isString(actual) and isString(expected))
    if not sameKind
        return label + ": expected " + FormatJson(expected) + " (" + type(expected) + "), got " + FormatJson(actual) + " (" + type(actual) + ")"
    end if
    if actual <> expected then return label + ": expected " + FormatJson(expected) + ", got " + FormatJson(actual)
    return ""
end function

function isString(v) as boolean
    return type(v) = "String" or type(v) = "roString"
end function

function isNumber(v) as boolean
    t = type(v)
    return t = "Integer" or t = "roInt" or t = "roInteger" or t = "Float" or t = "roFloat" or t = "Double" or t = "LongInteger"
end function
`;

if (!LIBS.length) {
    console.error('No transpiled libraries in out/staging. Run `npm run build` first.');
    process.exit(1);
}
fs.mkdirSync(WORK, { recursive: true });

let failed = 0;
let passed = 0;
for (const file of walk(path.join('tests', 'unit'), '.test.brs')) {
    const src = fs.readFileSync(file, 'utf8');
    const names = [...src.matchAll(/^\s*function\s+(test_\w+)\s*\(/gim)].map((m) => m[1]);
    const main = `sub Main()\n${names
        .map((n) => `    r = ${n}()\n    if r = "" then print "[unit] PASS ${n}" else print "[unit] FAIL ${n}: " + r`)
        .join('\n')}\n    print "[unit] END"\nend sub\n`;
    const runner = path.join(WORK, `${path.basename(file, '.brs')}.main.brs`);
    const assert = path.join(WORK, 'assert.brs');
    fs.writeFileSync(runner, main);
    fs.writeFileSync(assert, ASSERT);

    const res = spawnSync('node', [CLI, '-n', ...LIBS, assert, file, runner], { encoding: 'utf8' });
    const out = `${res.stdout}\n${res.stderr}`;
    const results = out.split(/\r?\n/).filter((l) => l.includes('[unit]'));
    if (!results.some((l) => l.includes('[unit] END'))) {
        failed++;
        console.error(`CRASH ${file}\n${out.split(/\r?\n/).filter((l) => l && !/wmic|operable program/.test(l)).join('\n')}`);
        continue;
    }
    for (const line of results) {
        if (line.includes('FAIL')) {
            failed++;
            console.error(`${file}: ${line.slice(line.indexOf('FAIL'))}`);
        } else if (line.includes('PASS')) passed++;
    }
}

console.log(`unit: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
