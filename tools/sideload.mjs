// Installs out/stroku2.zip on a Roku in developer mode.
//
//   ROKU_HOST=192.168.1.50 ROKU_PASS=<dev password> npm run sideload
//
// The password is the one set when enabling developer mode (user "rokudev").
// It is read from the environment only; never put it in a file in this repo,
// and agents never type it: the owner stores it once (setx ROKU_PASS ...).
import crypto from 'node:crypto';
import fs from 'node:fs';

export async function sideload({ host, pass, user = 'rokudev', zip = 'out/stroku2.zip' }) {
    if (!fs.existsSync(zip)) throw new Error(`${zip} not found; run npm run build first.`);
    const url = `http://${host}/plugin_install`;
    const body = () => {
        const form = new FormData();
        form.append('mysubmit', 'Install');
        form.append('archive', new Blob([fs.readFileSync(zip)]), 'stroku2.zip');
        return form;
    };
    // The developer installer uses HTTP digest auth: the first request gets a
    // challenge, the second answers it.
    const challenge = await fetch(url, { method: 'POST', body: body() });
    const header = challenge.headers.get('www-authenticate') ?? '';
    if (challenge.status !== 401 || !header.startsWith('Digest')) {
        throw new Error(`Unexpected response from ${host}: HTTP ${challenge.status}. Is developer mode enabled?`);
    }
    const params = Object.fromEntries([...header.matchAll(/(\w+)="?([^",]+)"?/g)].map((m) => [m[1], m[2]]));
    const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
    const cnonce = crypto.randomBytes(8).toString('hex');
    const nc = '00000001';
    const ha1 = md5(`${user}:${params.realm}:${pass}`);
    const ha2 = md5('POST:/plugin_install');
    const response = md5(`${ha1}:${params.nonce}:${nc}:${cnonce}:${params.qop}:${ha2}`);
    const auth = `Digest username="${user}", realm="${params.realm}", nonce="${params.nonce}", uri="/plugin_install", qop=${params.qop}, nc=${nc}, cnonce="${cnonce}", response="${response}"`;
    const res = await fetch(url, { method: 'POST', body: body(), headers: { Authorization: auth } });
    const text = await res.text();
    const message = text.match(/<font color="red">([^<]*)<\/font>/i)?.[1] ?? text.match(/Install Success|Identical to previous version/i)?.[0] ?? '';
    if (res.status === 401) throw new Error('Install refused: wrong developer password (ROKU_PASS).');
    if (res.status !== 200) throw new Error(`Install failed: HTTP ${res.status} ${message}`);
    return message || 'ok';
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
    const host = process.env.ROKU_HOST;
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
