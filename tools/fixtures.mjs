// Network fixtures for the emulator harness (D13). Maps real request URLs to
// local responses so goldens are deterministic and offline.
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const FONT = path.resolve('fonts', 'InterDisplay-Bold.ttf');
const artCache = new Map();

// Returns {status, contentType, body} for a fixture URL, or null when the URL
// has no fixture (the harness then fails the run). `body` is the POST body.
export function fixtureResponse(rawUrl, body = '') {
    const url = new URL(rawUrl);
    const profiles = profilesFixture(url, body);
    if (profiles) return profiles;
    // Recorded responses: tests/fixtures/http/<host>/<decoded path>.
    const file = path.join('tests', 'fixtures', 'http', url.host, ...decodeURIComponent(url.pathname).split('/').filter(Boolean));
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        const type = file.endsWith('.json') ? 'application/json' : file.endsWith('.srt') ? 'text/plain' : 'application/octet-stream';
        return { status: 200, contentType: type, body: fs.readFileSync(file) };
    }
    // Deliberate 404s, for stories that test a failed load.
    if (url.host === 'fixtures.stroku.test' && url.pathname.startsWith('/missing/')) {
        return { status: 404, contentType: 'text/plain', body: Buffer.from('missing on purpose') };
    }
    if (url.host === 'fixtures.stroku.test') {
        const m = url.pathname.match(/^\/art\/(poster|backdrop)\/([\w:-]+)\.png$/);
        if (!m) return null;
        return { status: 200, contentType: 'image/png', body: art(m[1], m[2], url.searchParams.get('title') ?? '') };
    }
    const generated = dynamicFixture(url);
    if (generated) return generated;
    return null;
}

// An account with Stremio profiles (D45), signed in with the key
// "fixture-family-key": Alex (main), Sam (PIN 1234) and Kids (own library, may
// not manage add-ons). Other keys fall through to the recorded responses.
function profilesFixture(url, body) {
    if (url.host !== 'api.strem.io' || !body) return null;
    const json = (value) => ({ status: 200, contentType: 'application/json', body: Buffer.from(JSON.stringify(value)) });
    const req = JSON.parse(body);
    const kids = req.authKey === 'fixture-kids-key';
    if (req.authKey !== 'fixture-family-key' && !kids) return null;
    if (url.pathname === '/api/getUser') {
        return json({ result: { _id: 'fam0', email: 'fixture@stroku.test', avatar: '', premiumPrefs: { userProfiles: {
            fam2: { name: 'Sam', hasPin: true, canManageAddons: true },
            fam0: { name: 'Alex', hasPin: false, canManageAddons: true },
            fam3: { name: 'Kids', hasPin: false, canManageAddons: false },
        } } } });
    }
    if (url.pathname === '/api/premiumPrefs/authenticateProfile') {
        if (req.profileId === 'fam3') return json({ result: { authKey: 'fixture-kids-key', user: { _id: 'fam3', parent_id: 'fam0' } } });
        if (req.profileId === 'fam2' && req.pin === '1234') return json({ result: { authKey: 'fixture-sam-key', user: { _id: 'fam2', parent_id: 'fam0' } } });
        return json({ error: { code: 54, message: 'Incorrect PIN.' } });
    }
    if (url.pathname === '/api/datastoreGet' && kids) return json({ result: [] });
    return null;
}

// Responses built from the URL, for ids that cannot be file names (they
// contain ":") or that every story needs in the same shape.
function dynamicFixture(url) {
    const json = (body) => ({ status: 200, contentType: 'application/json', body: Buffer.from(JSON.stringify(body)) });
    const p = decodeURIComponent(url.pathname);
    let m = p.match(/^\/meta\/(movie|series)\/(.+)\.json$/);
    if (url.host === 'v3-cinemeta.strem.io' && m) return json({ meta: fixtureMeta(m[1], m[2]) });
    // Search: a few titles per type; the query "nothing" finds none.
    m = p.match(/^\/catalog\/(movie|series)\/top\/search=(.+)\.json$/);
    if (m && url.host === 'v3-cinemeta.strem.io') {
        if (m[2] === 'nothing') return json({ metas: [] });
        const count = { movie: 5, series: 3 }[m[1]];
        return json({ metas: Array.from({ length: count }, (_, i) => fixtureMeta(m[1], `fxsearch${m[1][0]}${i}`)) });
    }
    // A Stroku Server phone app (StreamsScreen__Phone).
    if (url.host === 'phone.stroku.test:11470' && p === '/status') return json({ app: 'stroku-server', version: '1.0.0' });
    // A torrent still buffering on the phone, so the warm-up screen stays up.
    if (url.host === 'phone.stroku.test:11470' && p.endsWith('/stats.json')) return json({ state: 'buffering', name: 'Fixture', peers: 17, downloadBps: 900000, warmPercent: 42, error: '' });
    if (url.host === 'live.stroku.test') return liveFixture(p, json);
    if (url.host !== 'addon.stroku.test') return null;
    if (p === '/manifest.json') return json(FIXTURE_ADDON);
    if ((m = p.match(/^\/stream\/(\w+)\/(.+)\.json$/))) return json({ streams: fixtureStreams(m[2]) });
    if ((m = p.match(/^\/subtitles\/(\w+)\/(.+)\.json$/))) {
        return json({ subtitles: [
            { id: 'en1', lang: 'eng', url: 'https://addon.stroku.test/subs/en.srt' },
            { id: 'es1', lang: 'spa', url: 'https://addon.stroku.test/subs/es.srt' },
        ] });
    }
    if (p.startsWith('/subs/')) {
        const srt = '1\n00:00:01,000 --> 00:00:04,000\nThe archive opens at dawn.\n\n2\n00:00:05,000 --> 00:00:08,000\n<i>Nobody</i> remembers who locked it.\n';
        return { status: 200, contentType: 'text/plain', body: Buffer.from(srt) };
    }
    return null;
}

export const FIXTURE_ADDON = {
    id: 'test.stroku.addon',
    name: 'Stroku Test',
    version: '1.0.0',
    description: 'Fixture add-on with direct streams and subtitles.',
    types: ['movie', 'series'],
    idPrefixes: ['fx', 'tt'],
    resources: ['stream', 'subtitles'],
};

// A catalog add-on with live tv and channel catalogs (D29): no seasons, no
// IMDb ids, and meta only this add-on serves.
export const LIVE_ADDON = {
    id: 'test.stroku.live',
    name: 'Stroku Live',
    version: '1.0.0',
    description: 'Fixture add-on with live tv and channel catalogs.',
    types: ['tv', 'channel'],
    idPrefixes: ['fxlive:', 'fxchan:'],
    resources: ['catalog', 'meta', 'stream'],
    catalogs: [
        { type: 'tv', id: 'news', name: 'News', extra: [{ name: 'genre', options: ['World', 'Sports'] }] },
        { type: 'channel', id: 'creators', name: 'Creators' },
        { type: 'channel', id: 'search', name: 'Search', extra: [{ name: 'search', isRequired: true }] },
    ],
};

function liveFixture(p, json) {
    if (p === '/manifest.json') return json(LIVE_ADDON);
    let m = p.match(/^\/catalog\/(tv|channel)\/(news|creators)(?:\/genre=(.+))?\.json$/);
    if (m) {
        const count = m[1] === 'tv' ? 8 : 6;
        const offset = m[3] === 'Sports' ? 20 : 0;
        return json({ metas: Array.from({ length: count }, (_, i) => liveMeta(m[1], `${m[1] === 'tv' ? 'fxlive' : 'fxchan'}:${i + offset}`)) });
    }
    if ((m = p.match(/^\/meta\/(tv|channel)\/(.+)\.json$/))) return json({ meta: liveMeta(m[1], m[2], true) });
    if ((m = p.match(/^\/stream\/(tv|channel)\/(.+)\.json$/))) {
        const title = m[1] === 'tv' ? 'Live 1080p' : 'Upload 1080p';
        return json({ streams: [{ name: 'Stroku Live', title, url: 'https://video.stroku.test/clip.mp4' }] });
    }
    return null;
}

function liveMeta(type, id, full = false) {
    const n = Number(id.split(':')[1]);
    const names = ['Harbor News', 'Signal Sports', 'Orchard Weather', 'Kingdom Live', 'Frontier Talk', 'Archive Music', 'Garden Kids', 'Circuit Tech'];
    const name = type === 'tv' ? names[n % names.length] : `${names[n % names.length].split(' ')[0]} Studio`;
    const meta = {
        id,
        type,
        name,
        posterShape: 'square',
        poster: `https://fixtures.stroku.test/art/poster/${id}.png?title=${encodeURIComponent(name)}`,
        background: `https://fixtures.stroku.test/art/backdrop/${id}.png`,
        genres: type === 'tv' ? ['News'] : ['Entertainment'],
        description: type === 'tv' ? 'Around the clock coverage from the harbor town, live.' : 'Weekly videos from a small studio by the sea.',
    };
    if (full && type === 'channel') {
        meta.videos = Array.from({ length: 5 }, (_, i) => ({
            id: `${id}:v${5 - i}`,
            title: `Upload ${5 - i}`,
            released: new Date(Date.UTC(2026, 0, 30) - i * 7 * 86400000).toISOString(),
            overview: 'A short video from the studio.',
            thumbnail: `https://fixtures.stroku.test/art/backdrop/${id}-v${5 - i}.png`,
        }));
    }
    return meta;
}

function fixtureStreams(id) {
    const name = id.split(':')[0];
    const url = 'https://video.stroku.test/clip.mp4';
    return [
        { name: '[RD+] Stroku Test\n1080p', title: `${name}.1080p.WEB-DL\n\u{1F464} 412 \u{1F4BE} 2.1 GB ⚙ TestTracker`, url },
        { name: '[RD+] Stroku Test\n2160p', title: `${name}.2160p.HDR.REMUX\n\u{1F464} 88 \u{1F4BE} 14.2 GB ⚙ OtherTracker`, url: `${url}?hdr` },
        { name: 'Stroku Test', title: `${name} direct 720p`, url: `${url}?direct`, behaviorHints: { proxyHeaders: { request: { 'User-Agent': 'fixture' } } } },
        { name: 'Stroku Test\n1080p', title: 'Torrent only, no direct URL', infoHash: '0123456789abcdef0123456789abcdef01234567' },
    ];
}

// Series get Specials plus two seasons; release dates straddle a fixed day so
// calendar states are stable.
function fixtureMeta(type, id) {
    let h = 0;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const words = ['Northern', 'Silent', 'Glass', 'Paper', 'Iron', 'Velvet', 'Hollow', 'Golden'];
    const nouns = ['Harbor', 'Signal', 'Orchard', 'Kingdom', 'Frontier', 'Archive', 'Garden', 'Circuit'];
    const name = `${words[h % 8]} ${nouns[Math.floor(h / 8) % 8]}`;
    const meta = {
        id,
        type,
        name,
        poster: `https://fixtures.stroku.test/art/poster/${id}.png?title=${encodeURIComponent(name)}`,
        background: `https://fixtures.stroku.test/art/backdrop/${id}.png`,
        releaseInfo: '2024-',
        imdbRating: '7.8',
        runtime: type === 'series' ? '48 min' : '112 min',
        genres: ['Drama', 'Mystery'],
        cast: ['Ada Vale', 'Ren Ito', 'Mara Quist', 'Theo Lind'],
        description: 'A coastal town, a sealed archive, and a family that has kept its secrets for three generations.',
    };
    if (type === 'series') {
        const videos = [];
        const seasons = [[0, 2], [1, 8], [2, 6]];
        let day = 0;
        for (const [season, count] of seasons) {
            for (let e = 1; e <= count; e++) {
                const date = new Date(Date.UTC(2026, 0, 5) + day * 7 * 86400000);
                day++;
                videos.push({
                    id: `${id}:${season}:${e}`,
                    season,
                    episode: e,
                    name: season === 0 ? `Special ${e}` : `Chapter ${e}`,
                    released: date.toISOString(),
                    overview: `Episode ${e} of season ${season}. The archivist follows a lead that leads further back than expected.`,
                    thumbnail: `https://fixtures.stroku.test/art/backdrop/${id}-${season}-${e}.png`,
                });
            }
        }
        meta.videos = videos;
    }
    return meta;
}

// Deterministic artwork: a two-stop gradient picked from the id, with the
// title set in the display face for posters.
function art(kind, id, title) {
    const key = `${kind}/${id}/${title}`;
    if (artCache.has(key)) return artCache.get(key);
    let h = 0;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    // Ids differ only in their last characters; spread neighbors around the wheel.
    const hueA = (h * 137) % 360;
    const hueB = (hueA + 40 + (h % 80)) % 360;
    const [w, ht] = kind === 'poster' ? [440, 660] : [1280, 720];
    const text =
        kind === 'poster'
            ? `<text x="36" y="${ht - 60}" font-family="Inter Display" font-weight="700" font-size="54" fill="white">${escapeXml(title)}</text>`
            : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${ht}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="hsl(${hueA},55%,42%)"/><stop offset="1" stop-color="hsl(${hueB},60%,18%)"/>
  </linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <circle cx="${w * 0.72}" cy="${ht * 0.3}" r="${Math.min(w, ht) * 0.22}" fill="white" fill-opacity="0.12"/>
  ${text}
</svg>`;
    const png = new Resvg(svg, { font: { fontFiles: [FONT], loadSystemFonts: false, defaultFontFamily: 'Inter Display' } })
        .render()
        .asPng();
    artCache.set(key, png);
    return png;
}

function escapeXml(s) {
    return s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
}
