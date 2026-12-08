// Installs out/stroku2.zip on a Roku in developer mode.
//
//   ROKU_HOST=192.168.1.50 ROKU_PASS=<dev password> npm run sideload
//
// The password is the one set when enabling developer mode (user "rokudev").
// It is read from the environment only; never put it in a file in this repo,
// and agents never type it: the owner stores it once (setx ROKU_PASS ...).
import crypto from 'node:crypto';
import fs from 'node:fs';

// One request to the developer web server, which uses HTTP digest auth: the
// first request gets a challenge, the second answers it. `form` builds a fresh
// body for each attempt (a FormData body cannot be sent twice). `baseUrl`
// replaces http://<host> for a device behind a proxy (Roku Cloud Emulator),
// and `headers` are sent on both attempts.
export async function rokuRequest({ host, baseUrl = `http://${host}`, headers = {}, pass, user = 'rokudev', method = 'POST', path, form }) {
    const url = `${baseUrl}${path}`;
    const uri = new URL(url).pathname;
    const challenge = await fetch(url, { method, body: form?.(), headers });
    const header = challenge.headers.get('www-authenticate') ?? '';
    if (challenge.status !== 401 || !header.startsWith('Digest')) {
        throw new Error(`Unexpected response from ${baseUrl}${path}: HTTP ${challenge.status}. Is developer mode enabled?`);
    }
    const params = Object.fromEntries([...header.matchAll(/(\w+)="?([^",]+)"?/g)].map((m) => [m[1], m[2]]));
    const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
    const cnonce = crypto.randomBytes(8).toString('hex');
    const nc = '00000001';
    const ha1 = md5(`${user}:${params.realm}:${pass}`);
    const ha2 = md5(`${method}:${uri}`);
    const response = md5(`${ha1}:${params.nonce}:${nc}:${cnonce}:${params.qop}:${ha2}`);
    const auth = `Digest username="${user}", realm="${params.realm}", nonce="${params.nonce}", uri="${uri}", qop=${params.qop}, nc=${nc}, cnonce="${cnonce}", response="${response}"`;
    const res = await fetch(url, { method, body: form?.(), headers: { ...headers, Authorization: auth } });
    if (res.status === 401) throw new Error('Refused: wrong developer password (ROKU_PASS).');
    return res;
}

export async function sideload({ host, baseUrl, headers, pass, user = 'rokudev', zip = 'out/stroku2.zip' }) {
    if (!fs.existsSync(zip)) throw new Error(`${zip} not found; run npm run build first.`);
    const form = () => {
        const f = new FormData();
        f.append('mysubmit', 'Install');
        f.append('archive', new Blob([fs.readFileSync(zip)]), 'stroku2.zip');
        return f;
    };
    const res = await rokuRequest({ host, baseUrl, headers, pass, user, path: '/plugin_install', form });
    const text = await res.text();
    const message = text.match(/<font color="red">([^<]*)<\/font>/i)?.[1] ?? text.match(/Install Success|Identical to previous version/i)?.[0] ?? '';
    if (res.status !== 200) throw new Error(`Install failed: HTTP ${res.status} ${message}`);
    return message || 'ok';
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
    const host = process.env.ROKU_HOST?.trim();
    const pass = process.env.ROKU_PASS;
    if (!host || !pass) {
        console.error('Set ROKU_HOST and ROKU_PASS (developer mode password).');
        process.exit(1);
    }
    try {
        console.log(`Installed on ${host}: ${await sideload({ host, pass, user: process.env.ROKU_USER, zip: process.argv[2] })}`);
    } catch (e) {
        console.error(e.message);
        process.exit(1);
    }
}
