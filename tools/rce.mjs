// Smoke test on a Roku Cloud Emulator (RCE) virtual device: start it, sideload
// a zip, run device.mjs steps against it, save the console log and a
// screenshot, and stop it. RCE bills every minute a device runs, so the device
// is always stopped: in `finally`, on Ctrl+C / SIGTERM, and by the server's own
// max runtime (RCE_MAX_RUNTIME) if this process dies outright.
//
//   node tools/rce.mjs smoke [--zip out/stroku2.zip] [--steps "launch,sleep:10000"] [--params k=v,...] [--any-build]
//   node tools/rce.mjs status          the device and its firmware options
//   node tools/rce.mjs stop            stop the device if it is running
//
// Environment (never put any of these in a file in this repo):
//   RCE_TOKEN        personal access token (Launchpad > Cloud Emulator > Tokens)
//   RCE_DEVICE_ID    the virtual device to use. Set it up once in the web viewer:
//                    turn on Dev Mode and "Control by mobile apps", then save a
//                    snapshot, so every run starts with developer mode on.
//   RCE_DEV_PASS     the developer password chosen when turning on Dev Mode
//   RCE_SNAPSHOT_ID  optional; defaults to the device's last snapshot
//   RCE_FIRMWARE     optional firmware_version_id; defaults to the first one
//                    listed for the device type (see `status`)
//   RCE_MAX_RUNTIME  optional server-side cap in seconds (default 900)
//
// API: https://developer.roku.com/dev/docs/rce-api-guide
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runDevice, focusedNode } from './device.mjs';
import { sideload, rokuRequest } from './sideload.mjs';

const CORE = process.env.RCE_API ?? 'https://api.rce.roku.com';
const DEVICE = process.env.RCE_DEVICE_API ?? 'https://device.rce.roku.com';
const OUT = '.emu/rce';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function env(name) {
    const v = process.env[name]?.trim();
    if (!v) throw new Error(`${name} is not set (see the header of tools/rce.mjs).`);
    return v;
}

async function core(method, p, body) {
    const res = await fetch(`${CORE}${p}`, {
        method,
        headers: { Authorization: `Bearer ${env('RCE_TOKEN')}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${p}: HTTP ${res.status} ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
}

const getDevice = (id) => core('GET', `/api/v1/devices/${id}`);
const isRunning = (d) => d.status === 'running' || d.status === 'pending' || !!d.running_device;

// The Device API proxies a running instance: ECP and the developer web server
// over HTTPS, the debug consoles over WSS. The token goes in X-Authorization
// so that Authorization stays free for the developer server's digest auth.
export function rceLink(instanceUuid, token) {
    const base = `${DEVICE}/instance/${instanceUuid}`;
    const auth = { 'X-Authorization': `Bearer ${token}` };
    return {
        base,
        auth,
        http: (port, p, init = {}) => fetch(`${base}/api/v0/port/${port}/http${p}`, { ...init, headers: { ...auth, ...init.headers } }),
        console: (onData, onError) => {
            const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/api/v0/port/8085`, { headers: { ...auth, Authorization: `Bearer ${token}` } });
            ws.binaryType = 'arraybuffer';
            ws.addEventListener('message', (e) => onData(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString('utf8')));
            ws.addEventListener('error', (e) => onError(new Error(e.message ?? 'websocket error')));
            return { close: () => ws.close() };
        },
    };
}

async function stopDevice(id, why) {
    console.log(`rce: stopping device ${id} (${why})`);
    try {
        await core('POST', `/api/v1/devices/${id}/stop`);
    } catch (e) {
        console.error(`rce: stop request failed: ${e.message}`);
    }
    for (let i = 0; i < 24; i++) {
        try {
            const d = await getDevice(id);
            if (!isRunning(d)) return console.log(`rce: device ${id} is ${d.status}`);
        } catch {
            // Keep polling; one failed status call is not a running device.
        }
        await sleep(5000);
    }
    console.error(`rce: WARNING device ${id} still reports running after 2 min. Check the Devices page; it will stop at max runtime.`);
    process.exitCode = 1;
}

async function screenshot(link, pass, file) {
    // The developer web server's Utilities > Screenshot: one POST takes it,
    // the page names the image, a GET fetches it.
    const form = () => {
        const f = new FormData();
        f.append('mysubmit', 'Screenshot');
        f.append('archive', new Blob([]), '');
        return f;
    };
    const res = await rokuRequest({ baseUrl: `${link.base}/sideload`, headers: link.auth, pass, path: '/plugin_inspect', form });
    const html = await res.text();
    const img = html.match(/pkgs\/dev\.(png|jpg)\?time=\d+/)?.[0] ?? html.match(/pkgs\/dev\.(png|jpg)/)?.[0];
    if (!img) throw new Error('no screenshot link in the response');
    const get = await rokuRequest({ baseUrl: `${link.base}/sideload`, headers: link.auth, pass, method: 'GET', path: `/${img.split('?')[0]}` });
    if (!get.ok) throw new Error(`HTTP ${get.status}`);
    const ext = img.includes('.png') ? 'png' : 'jpg';
    fs.writeFileSync(`${file}.${ext}`, Buffer.from(await get.arrayBuffer()));
    return `${file}.${ext}`;
}

async function smoke(args) {
    const opt = (name, def) => (args.includes(name) ? args[args.indexOf(name) + 1] : def);
    const zip = opt('--zip', 'out/stroku2.zip');
    const steps = opt('--steps', 'launch,sleep:10000').split(',').map((s) => s.trim()).filter(Boolean);
    const params = Object.fromEntries((opt('--params', 'debug=nosync') || '').split(',').filter(Boolean).map((kv) => kv.split('=')));
    const anyBuild = args.includes('--any-build') || zip !== 'out/stroku2.zip';
    if (!fs.existsSync(zip)) throw new Error(`${zip} not found; run npm run build first.`);
    const id = env('RCE_DEVICE_ID');
    const token = env('RCE_TOKEN');
    const pass = env('RCE_DEV_PASS');
    const maxRuntime = Number(process.env.RCE_MAX_RUNTIME ?? 900);

    let device = await getDevice(id);
    if (isRunning(device)) throw new Error(`device ${id} is already ${device.status}; stop it first (node tools/rce.mjs stop) so this run does not stop someone else's session.`);
    let firmware = process.env.RCE_FIRMWARE?.trim();
    if (!firmware) {
        const list = await core('GET', '/api/v1/firmwareVersions');
        firmware = (Array.isArray(list) ? list : (list.items ?? [])).find((f) => f.device_type === device.device_type)?.firmware_version_id;
        if (!firmware) throw new Error('no firmware version found for this device type; set RCE_FIRMWARE.');
    }
    const snapshot = Number(process.env.RCE_SNAPSHOT_ID ?? device.last_snapshot);

    fs.mkdirSync(OUT, { recursive: true });
    let started = false;
    const onSignal = async (sig) => {
        if (started) await stopDevice(id, sig);
        process.exit(130);
    };
    process.once('SIGINT', onSignal);
    process.once('SIGTERM', onSignal);
    const t0 = Date.now();
    try {
        console.log(`rce: starting device ${id} (${device.device_type}, snapshot ${snapshot}, ${firmware}, max ${maxRuntime} s)`);
        started = true;
        await core('POST', `/api/v1/devices/${id}/start`, { snapshot_id: snapshot, firmware_version_id: firmware, max_runtime: maxRuntime });
        while (!device.running_device?.instance_uuid || device.status !== 'running') {
            if (device.status === 'failed') throw new Error('device failed to start');
            if (Date.now() - t0 > 5 * 60_000) throw new Error(`device still ${device.status} after 5 min`);
            await sleep(5000);
            device = await getDevice(id);
        }
        const link = rceLink(device.running_device.instance_uuid, token);
        console.log(`rce: running after ${Math.round((Date.now() - t0) / 1000)} s`);

        // ECP answers once the OS has booted; device-info also says whether
        // developer mode is on, which sideloading needs.
        let info = '';
        for (let i = 0; i < 36 && !info.includes('<device-info'); i++) {
            if (i) await sleep(5000);
            info = await link.http(8060, '/query/device-info').then((r) => (r.ok ? r.text() : '')).catch(() => '');
        }
        if (!info.includes('<device-info')) throw new Error('ECP did not answer within 3 min (are Dev Mode and "Control by mobile apps" on in the snapshot?)');
        const field = (name) => info.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1] ?? '?';
        console.log(`rce: ${field('friendly-model-name')} ${field('model-name')}, OS ${field('software-version')}, UI ${field('ui-resolution')}, developer mode ${field('developer-enabled')}`);

        const installed = await sideload({ baseUrl: `${link.base}/sideload`, headers: link.auth, pass, zip });
        console.log(`rce: sideload ${zip}: ${installed}`);
        if (!/Install Success|Identical/i.test(installed)) throw new Error(`sideload did not succeed: ${installed}`);

        const { log, errors, results } = await runDevice({ link, params, steps, out: path.join(OUT, 'console.log'), echo: true, anyBuild });
        // A zip from another checkout (CI builds the app at any ref) carries
        // its stamp beside it; the app must print exactly that one.
        const stampFile = path.join(path.dirname(zip), 'staging', 'build.txt');
        if (anyBuild && steps.includes('launch') && fs.existsSync(stampFile)) {
            const stamp = fs.readFileSync(stampFile, 'utf8').trim();
            if (!log.includes(`[app] build ${stamp}`)) errors.push(`app did not print build ${stamp}; the sideload may not have taken`);
        }
        const node = await focusedNode(link).catch(() => null);
        const shot = await screenshot(link, pass, path.join(OUT, 'screen')).catch((e) => `failed (${e.message})`);
        fs.writeFileSync(path.join(OUT, 'app-ui.xml'), await (await link.http(8060, '/query/app-ui')).text().catch(() => ''));
        const summary = { ok: !errors.length, zip, steps, errors, results, focused: node, screenshot: shot, os: field('software-version'), seconds: Math.round((Date.now() - t0) / 1000) };
        fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
        console.log(`\nrce: focused ${node ? `${node.type}#${node.id}` : 'nothing'}, screenshot ${shot}`);
        if (errors.length) {
            console.error(`rce: FAILED: ${errors.join(' | ')}`);
            process.exitCode = 1;
        } else console.log(`rce: smoke ok (${OUT})`);
    } finally {
        if (started) await stopDevice(id, 'run finished');
        console.log(`rce: billed time about ${Math.ceil((Date.now() - t0) / 60_000)} min`);
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [cmd, ...args] = process.argv.slice(2);
    try {
        if (cmd === 'smoke') await smoke(args);
        else if (cmd === 'stop') {
            const id = env('RCE_DEVICE_ID');
            const d = await getDevice(id);
            if (isRunning(d)) await stopDevice(id, 'requested');
            else console.log(`rce: device ${id} is ${d.status}; nothing to stop`);
        } else if (cmd === 'status') {
            const d = await getDevice(env('RCE_DEVICE_ID'));
            console.log(JSON.stringify({ id: d.id, name: d.name, device_type: d.device_type, status: d.status, last_snapshot: d.last_snapshot, last_snapshot_name: d.last_snapshot_name }, null, 2));
            console.log(JSON.stringify(await core('GET', '/api/v1/firmwareVersions'), null, 2));
        } else {
            console.error('Usage: node tools/rce.mjs smoke|status|stop (see the header of tools/rce.mjs)');
            process.exit(1);
        }
    } catch (e) {
        console.error(`rce: ${e.message}`);
        process.exitCode = 1;
    }
    // An open console socket or keep-alive connection must not hold the
    // process (or a CI job) open once the device is stopped.
    process.exit();
}
