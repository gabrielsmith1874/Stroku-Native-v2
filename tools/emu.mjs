// Drives the brs-engine browser simulator headlessly: injects the built package,
// replays a key script, and saves screenshots plus the BrightScript console.
//
//   node tools/emu.mjs [--params k=v,k=v] [--mode 720p] [--steps "wait:ready,shot:name,key:right,sleep:300"]
//                      [--zip out/stroku2.zip] [--out .emu] [--headed] [--fixtures]
//
// Steps:
//   wait:<marker>   wait until the app prints "[emu] <marker>" (default timeout 20s)
//   waitnew:<marker> same, counting only output since the last key (a marker
//                   that already appeared, such as a reload of the same page)
//   key:<name>      send a remote key (up/down/left/right/select/back/info/...)
//   sleep:<ms>      fixed delay, for animations
//   shot:<name>     save <out>/<name>.png at 1920x1080
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { EMU_URL, BRS_ENGINE_DIR } from './paths.mjs';
import { fixtureResponse } from './fixtures.mjs';

const KEY_HOLD_MS = 50;
const KEY_GAP_MS = Number(process.env.EMU_KEY_GAP_MS ?? 150);

// `overlay` (showcase mode, tools/showcase.mjs) is a directory of recorded
// responses served before the fixtures; anything missing is fetched live and
// recorded there.
export async function runEmu({ zip = 'out/stroku2.zip', params = {}, steps = [], out = '.emu', headed = false, fixtures = false, mode = '1080p', overlay = '' } = {}) {
    fs.mkdirSync(out, { recursive: true });
    const server = await ensureServer();
    const browser = await chromium.launch({ headless: !headed });
    const logs = [];
    const errors = [];
    const shots = [];
    try {
        const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
        await routeExternal(context, fixtures, errors, overlay);
        const page = await context.newPage();
        page.on('console', (msg) => {
            const text = msg.text();
            logs.push(text);
            if (isBrsError(text)) errors.push(text);
        });
        page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

        await page.goto(EMU_URL, { waitUntil: 'load' });
        await page.waitForFunction(() => globalThis.brs?.execute, null, { timeout: 30000 });
        // The engine mounts its data volume once initialized; executing earlier races it.
        await page.waitForTimeout(500);

        const b64 = fs.readFileSync(zip).toString('base64');
        // An HD device (720p UI) gets the FHD scene scaled down, as on a Roku.
        await page.evaluate((m) => globalThis.brs.setDisplayMode(m), mode);
        await page.evaluate(({ b64, params }) => {
            const bin = atob(b64);
            const buf = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
            const map = new Map([['source', 'homescreen'], ...Object.entries(params)]);
            globalThis.brs.execute('stroku2.zip', buf.buffer, { entryPoint: true, debugOnCrash: false }, map);
        }, { b64, params });

        let sinceKey = 0;
        for (const step of steps) {
            const [kind, ...rest] = step.split(':');
            const arg = rest.join(':');
            if (kind === 'wait') await waitForMarker(page, logs, errors, arg);
            else if (kind === 'waitnew') await waitForMarker(page, logs, errors, arg, 20000, sinceKey);
            else if (kind === 'key') {
                sinceKey = logs.length;
                // sendKeyPress holds the key down for 300 ms by default; a press
                // that starts while the previous key is still down is swallowed.
                await sendKey(page, logs, errors, arg, Boolean(params.story));
            }
            else if (kind === 'sleep') await page.waitForTimeout(Number(arg));
            else if (kind === 'shot') shots.push(await shot(page, path.join(out, `${arg}.png`), errors));
            else throw new Error(`Unknown step: ${step}`);
            if (errors.length) break;
        }
    } finally {
        fs.writeFileSync(path.join(out, 'console.log'), logs.join('\n'));
        await browser.close();
        if (server) server.kill();
    }
    return { logs, errors, shots };
}

// In story runs KScene prints "[emu] key:<name>" for every key release, so a
// key is only done once the app has seen it. A busy render thread (images
// loading) drops presses; those are resent once before failing the run.
// Step key name -> [simulator key, name onKeyEvent reports].
const KEY_NAMES = { ok: ['select', 'OK'], select: ['select', 'OK'], options: ['info', 'options'], info: ['info', 'options'], rev: ['rev', 'rewind'], fwd: ['fwd', 'fastforward'] };

async function sendKey(page, logs, errors, step, acked) {
    const [key, reported] = KEY_NAMES[step.toLowerCase()] ?? [step, step];
    const press = () => page.evaluate(([k, hold]) => globalThis.brs.sendKeyPress(k, hold), [key, KEY_HOLD_MS]);
    if (!acked) {
        await press();
        await page.waitForTimeout(KEY_GAP_MS);
        return;
    }
    const needle = `[emu] key:${reported}`;
    const count = () => logs.filter((l) => l.includes(needle)).length;
    for (let attempt = 0; attempt < 2; attempt++) {
        const before = count();
        await press();
        const start = Date.now();
        while (Date.now() - start < 4000) {
            await page.waitForTimeout(50);
            if (count() > before) {
                await page.waitForTimeout(KEY_GAP_MS);
                return;
            }
        }
    }
    errors.push(`key "${step}" was never acknowledged by the app`);
}

// External requests never go straight from the page:
// - fixture mode answers them from tests/fixtures and fails on anything else;
// - live mode fetches them from Node and adds CORS headers, because the
//   simulator downloads with browser XHR and a cross-origin redirect without
//   CORS headers (metahub images 307 to another host) fails there even though
//   it works on a Roku.
async function routeExternal(context, fixtures, errors, overlay) {
    const local = new URL(EMU_URL).host;
    await context.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.host === local || !url.protocol.startsWith('http')) return route.continue();
        // The simulator page's own fonts and scripts are not app traffic; the
        // app downloads with XHR from the engine worker.
        const kind = route.request().resourceType();
        // There is no fixture video, so in fixture mode media fails fast and
        // deterministically instead of waiting on DNS.
        if (kind === 'media' && fixtures) return route.fulfill({ status: 404, body: 'no fixture video' });
        if (kind !== 'xhr' && kind !== 'fetch') return route.continue();
        if (route.request().method() === 'OPTIONS') {
            return route.fulfill({ status: 204, headers: corsHeaders() });
        }
        if (overlay) {
            const res = await overlayResponse(overlay, url, route);
            if (res) return route.fulfill({ status: res.status, contentType: res.contentType, headers: corsHeaders(), body: res.body });
        }
        if (fixtures) {
            const res = fixtureResponse(url.href, route.request().postData() ?? '');
            if (!res) {
                errors.push(`no fixture for ${url.href}`);
                return route.fulfill({ status: 404, headers: corsHeaders(), body: 'no fixture' });
            }
            return route.fulfill({ status: res.status, contentType: res.contentType, headers: corsHeaders(), body: res.body });
        }
        try {
            const res = await route.fetch();
            await route.fulfill({ response: res, headers: { ...res.headers(), ...corsHeaders() } });
        } catch {
            await route.abort();
        }
    });
}

// Recorded file for the URL, or a live fetch that is then recorded. Hosts
// under .test are fixture-only and fall through to fixtureResponse.
async function overlayResponse(dir, url, route) {
    const rel = [url.host, ...decodeURIComponent(url.pathname + url.search).split('/').filter(Boolean)].map((p) => p.replace(/[?:*"<>|]/g, '_'));
    const file = path.join(dir, ...rel);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
        if (url.host.endsWith('.test')) return null;
        let res;
        try {
            res = await route.fetch();
        } catch {
            return null;
        }
        if (!res.ok()) return { status: res.status(), contentType: 'text/plain', body: Buffer.from('') };
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, await res.body());
    }
    const body = fs.readFileSync(file);
    const type = body[0] === 0x7b || body[0] === 0x5b ? 'application/json' : body[0] === 0x89 ? 'image/png' : body[0] === 0xff ? 'image/jpeg' : 'application/octet-stream';
    return { status: 200, contentType: type, body };
}

function corsHeaders() {
    return {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
    };
}

function isBrsError(text) {
    return /BRIGHTSCRIPT: ERROR|Runtime Error|Syntax Error|\bcrashed\b|Backtrace:|Error creating XML component|EXIT_BRIGHTSCRIPT_CRASH|attempted with invalid|\[kit\] (unknown|navigate: unknown)/i.test(text);
}

async function waitForMarker(page, logs, errors, marker, timeout = 20000, from = 0) {
    const needle = `[emu] ${marker}`;
    const start = Date.now();
    while (!logs.slice(from).some((l) => l.includes(needle))) {
        if (errors.length) return;
        if (Date.now() - start > timeout) {
            errors.push(`timeout waiting for marker "${marker}"`);
            return;
        }
        await page.waitForTimeout(100);
    }
    // One extra frame so the marker's state is on screen.
    await page.waitForTimeout(150);
}

// The canvas is drawn at the Roku display resolution; copy its backing store
// instead of screenshotting the scaled-down element. The simulator now and
// then exposes a blank frame, and animations may still be running, so a shot
// is only taken once two consecutive frames are identical and not blank.
async function shot(page, file, errors) {
    const grab = () =>
        page.evaluate(() => {
            const src = document.getElementById('display');
            const c = document.createElement('canvas');
            c.width = 1920;
            c.height = 1080;
            const ctx = c.getContext('2d');
            ctx.drawImage(src, 0, 0, 1920, 1080);
            const px = ctx.getImageData(0, 0, 1920, 1080).data;
            let lit = false;
            for (let i = 0; i < px.length; i += 4 * 997) {
                if (px[i] || px[i + 1] || px[i + 2]) {
                    lit = true;
                    break;
                }
            }
            return { url: c.toDataURL('image/png'), lit };
        });
    let prev = null;
    // About 5 s: under full-suite load, late image loads can repaint for a while.
    for (let attempt = 0; attempt < 30; attempt++) {
        const frame = await grab();
        if (frame.lit && prev && frame.url === prev.url) {
            fs.writeFileSync(file, Buffer.from(frame.url.split(',')[1], 'base64'));
            return file;
        }
        prev = frame.lit ? frame : null;
        await page.waitForTimeout(150);
    }
    if (prev) fs.writeFileSync(file, Buffer.from(prev.url.split(',')[1], 'base64'));
    errors.push(`shot ${path.basename(file)}: frame never settled (blank or still animating)`);
    return file;
}

async function isUp() {
    try {
        const res = await fetch(EMU_URL);
        return res.ok;
    } catch {
        return false;
    }
}

// Reuses a running simulator (for example one opened in the preview pane) and
// only owns the server it had to start.
async function ensureServer() {
    if (await isUp()) return null;
    const child = spawn('npx', ['webpack', 'serve', '--config', 'config/webpack.config.js', '--no-open'], {
        cwd: path.join(BRS_ENGINE_DIR, 'packages', 'browser'),
        shell: true,
        stdio: 'ignore',
    });
    for (let i = 0; i < 120; i++) {
        if (await isUp()) return child;
        await new Promise((r) => setTimeout(r, 500));
    }
    child.kill();
    throw new Error(`Simulator did not start at ${EMU_URL}`);
}

function parseArgs(argv) {
    const opts = { params: {}, steps: [] };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--params') {
            for (const kv of argv[++i].split(',')) {
                const [k, v] = kv.split('=');
                opts.params[k] = v ?? '';
            }
        } else if (a === '--steps') opts.steps = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
        else if (a === '--zip') opts.zip = argv[++i];
        else if (a === '--out') opts.out = argv[++i];
        else if (a === '--headed') opts.headed = true;
        else if (a === '--fixtures') opts.fixtures = true;
        else if (a === '--mode') opts.mode = argv[++i];
        else throw new Error(`Unknown argument: ${a}`);
    }
    return opts;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
    const opts = parseArgs(process.argv.slice(2));
    if (!opts.steps.length) opts.steps = ['wait:ready', 'shot:screen'];
    const { errors, shots } = await runEmu(opts);
    for (const s of shots) console.log(`shot ${s}`);
    if (errors.length) {
        console.error(errors.join('\n'));
        process.exit(1);
    }
}
