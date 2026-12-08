// Drives the dev channel on a real Roku: the device counterpart of emu.mjs.
// Uses only unauthenticated interfaces: ECP (8060) for launch, keys, and the
// live SceneGraph tree (/query/app-ui), and the BrightScript console (8085)
// for logs. Sideloading is separate (sideload.mjs) because it needs the
// developer password. The same steps run on a Roku Cloud Emulator device
// through tools/rce.mjs, which passes its own `link` in place of `host`.
//
//   ROKU_HOST=10.0.0.241 node tools/device.mjs [--params k=v,...] [--steps "launch,wait:board,key:down,expect:focused=KShelf"]
//
// Steps:
//   launch                        start the dev channel with --params as deep-link args
//   wait:<marker>                 until the app prints "[emu] <marker>" (30 s)
//   waitnew:<marker>              same, counting only output since the last key
//   key:<name>                    up down left right ok back options play rev fwd replay home,
//                                 or any ECP key such as Lit_a (one typed character)
//   when:focused=<Type>#<id>:<key>  press the key only if that node has focus (owner-data prompts)
//   sleep:<ms>
//   expect:focused=<Type>[#<id>]  the deepest focused node in /query/app-ui matches
//   expect:player=<state>         Roku media player state: play, pause, buffer, startup, close
//   expect:setup                  phone setup server on :8324 serves its form and rejects bad URLs
//   expect:text=<substring>       some node on screen shows this text (never echoed beyond the
//                                 expectation, so it may name user content safely)
import net from 'node:net';
import fs from 'node:fs';

const KEYS = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', select: 'Select', ok: 'Select', back: 'Back', info: 'Info', options: 'Info', play: 'Play', rev: 'Rev', fwd: 'Fwd', replay: 'InstantReplay', home: 'Home' };
export const ERROR_RE = /BRIGHTSCRIPT: ERROR|Runtime Error|Type Mismatch|Backtrace|Brightscript Debugger>|\[kit\] (unknown|navigate: unknown)/i;

// The stamp of the build the TV should run: the dev build, or the release
// build (npm run package) when release is set.
const buildFile = (release) => (release ? 'out/release/staging/build.txt' : 'out/staging/build.txt');
const sleep = (ms) =>new Promise((r) => setTimeout(r, ms));

// How runDevice reaches a device: HTTP to one of its ports, and the
// BrightScript console stream. This one is a Roku on the LAN.
export function lanLink(host) {
    return {
        http: (port, path, init) => fetch(`http://${host}:${port}${path}`, init),
        console: (onData, onError) => {
            const socket = net.connect(8085, host);
            socket.setEncoding('utf8');
            socket.on('data', onData);
            socket.on('error', onError);
            return { close: () => socket.destroy() };
        },
    };
}

const asLink = (target) => (typeof target === 'string' ? lanLink(target) : target);

export async function focusedNode(target) {
    const xml = await (await asLink(target).http(8060, '/query/app-ui')).text();
    const focused = [...xml.matchAll(/<(\w+)([^>]*?)\sfocused="true"([^>]*)>/g)];
    if (!focused.length) return null;
    const last = focused[focused.length - 1];
    const attrs = last[2] + last[3];
    return { type: last[1], id: attrs.match(/\sname="([^"]*)"/)?.[1] ?? '', bounds: attrs.match(/\sbounds="\{([^}]*)\}"/)?.[1] ?? '' };
}

export async function runDevice({ host, link = lanLink(host), params = {}, steps = [], out = '.emu/device.log', echo = false, anyBuild = false, release = false }) {
    let log = '';
    // The console replays recent history on connect; markers and errors count
    // only after launch.
    let since = 0;
    let launched = false;
    let sinceKey = 0;
    const errors = [];
    const results = [];
    const consoleStream = link.console(
        (d) => {
            log += d;
            if (echo) process.stdout.write(d);
            if (launched) for (const line of d.split(/\r?\n/)) if (ERROR_RE.test(line)) errors.push(line.trim());
        },
        (e) => errors.push(`console: ${e.message}`),
    );
    const ecp = (path) => link.http(8060, path, { method: 'POST' });

    await sleep(500);
    for (const step of steps) {
        const [kind, ...rest] = step.split(':');
        const arg = rest.join(':');
        if (kind === 'launch') {
            // A sideload the owner just ran may still be installing, so a stale
            // build gets two more launches 10 s apart before it counts as an error.
            const q = new URLSearchParams(params).toString();
            const file = buildFile(release);
            const local = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : '';
            let stamp = null;
            for (let attempt = 0; attempt < 3; attempt++) {
                if (attempt > 0) await sleep(10000);
                // Relaunching a running dev channel is ignored, so go home first.
                await ecp('/keypress/Home');
                await sleep(1500);
                since = log.length;
                launched = true;
                await ecp(`/launch/dev${q ? `?${q}` : ''}`);
                const start = Date.now();
                stamp = null;
                while (!stamp && Date.now() - start < 15000) {
                    stamp = log.slice(since).match(/\[app\] build (\S+)/)?.[1];
                    if (!stamp) await sleep(100);
                }
                if (anyBuild || !local || stamp === local) break;
            }
            if (anyBuild) console.log(`  (TV runs build ${stamp ?? '(none)'}; --any-build skips the stamp check)`);
            else if (local && stamp !== local) errors.push(`TV runs build ${stamp ?? '(none)'}, out/ has ${local}: sideload out/stroku2.zip first`);
        } else if (kind === 'when') {
            // when:focused=<Type>#<id>:<key>  presses the key only if that node has
            // focus, for prompts that depend on the owner's data (a Resume dialog).
            const m = arg.match(/^focused=([^:]+):(.+)$/);
            if (!m) throw new Error(`Bad when step: ${step}`);
            const node = await focusedNode(link);
            const [type, id] = m[1].split('#');
            if (node && node.type === type && (!id || node.id === id)) {
                sinceKey = log.length;
                await ecp(`/keypress/${KEYS[m[2].toLowerCase()] ?? m[2]}`);
                await sleep(250);
            }
        } else if (kind === 'key') {
            sinceKey = log.length;
            await ecp(`/keypress/${KEYS[arg.toLowerCase()] ?? arg}`);
            await sleep(250);
        } else if (kind === 'sleep') await sleep(Number(arg));
        else if (kind === 'wait' || kind === 'waitnew') {
            const start = Date.now();
            const from = kind === 'wait' ? since : sinceKey;
            const seen = () => log.slice(from).includes(`[emu] ${arg}`);
            while (!seen() && Date.now() - start < 30000 && !errors.length) await sleep(100);
            if (!seen()) errors.push(`timeout waiting for marker "${arg}"`);
        } else if (kind === 'expect') {
            const [what, expected] = arg.split('=');
            if (what === 'text') {
                const xml = await (await link.http(8060, '/query/app-ui')).text();
                const ok = xml.includes(`text="${expected}`) || xml.includes(expected);
                results.push({ step, ok, actual: ok ? expected : 'not on screen' });
                if (!ok) errors.push(`expected text "${expected}" on screen`);
                if (errors.length) break;
                continue;
            }
            if (what === 'setup') {
                // Phone setup server (parity section 7): the page, and both
                // validation errors. Never posts a valid URL, so nothing installs.
                const post = (body) => link.http(8324, '/', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
                const page = await (await link.http(8324, '/')).text();
                const empty = await post('manifest=');
                const http = await post('manifest=' + encodeURIComponent('http://example.com/manifest.json'));
                const checks = [
                    ['page has the form', page.includes('<form')],
                    ['empty POST is 400 "A manifest URL is required."', empty.status === 400 && (await empty.text()).includes('A manifest URL is required.')],
                    ['http:// POST is 400 "complete HTTPS URL"', http.status === 400 && (await http.text()).includes('complete HTTPS URL')],
                ];
                for (const [label, ok] of checks) {
                    results.push({ step: `${step} ${label}`, ok, actual: ok ? 'ok' : 'failed' });
                    if (!ok) errors.push(`setup server: ${label}`);
                }
                if (errors.length) break;
                continue;
            }
            if (what === 'player') {
                // Roku's own player state: play, pause, buffer, startup, close.
                const xml = await (await link.http(8060, '/query/media-player')).text();
                const state = xml.match(/<player[^>]*\sstate="([^"]+)"/)?.[1] ?? 'none';
                const ok = state === expected;
                results.push({ step, ok, actual: state });
                if (!ok) errors.push(`expected player ${expected}, got ${state}`);
                if (errors.length) break;
                continue;
            }
            if (what !== 'focused') throw new Error(`Unknown expectation: ${arg}`);
            const node = await focusedNode(link);
            const [type, id] = expected.split('#');
            const ok = node && node.type === type && (!id || node.id === id);
            const actual = node ? `${node.type}${node.id ? `#${node.id}` : ''}` : 'nothing';
            results.push({ step, ok, actual });
            if (!ok) errors.push(`expected focused ${expected}, got ${actual}`);
        } else throw new Error(`Unknown step: ${step}`);
        if (errors.length) break;
    }
    await sleep(800);
    consoleStream.close();
    fs.mkdirSync('.emu', { recursive: true });
    fs.writeFileSync(out, log);
    return { log, errors, results };
}

if (process.argv[1] && import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
    const host = process.env.ROKU_HOST?.trim();
    if (!host) {
        console.error('Set ROKU_HOST.');
        process.exit(1);
    }
    const args = process.argv.slice(2);
    let steps = ['launch', 'wait:ready'];
    let params = {};
    let out = '.emu/device.log';
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--steps') steps = args[++i].split(',').map((s) => s.trim()).filter(Boolean);
        else if (args[i] === '--params') params = Object.fromEntries(args[++i].split(',').map((kv) => kv.split('=')));
        else if (args[i] === '--out') out = args[++i];
    }
    const anyBuild = args.includes('--any-build');
    const release = args.includes('--release');
    const { errors } = await runDevice({ host, params, steps, out, echo: true, anyBuild, release });
    if (errors.length) {
        console.error(`\nFAILED: ${errors.join(' | ')}`);
        process.exit(1);
    }
    console.log(`\ndevice: ok (log ${out})`);
}
