// Website screenshots. Runs the @showcase stories in the emulator with real
// Cinemeta data for public-domain and Creative Commons titles, so the site
// shows the real app with real artwork that is free to publish.
//
//   npm run build && node tools/showcase.mjs [--out ../site/img/screens] [Story ...]
//
// Responses are recorded under .emu/showcase/http (delete it to refresh);
// catalogs and the fixture add-on's streams are written there first so every
// row lists only the titles below. Shots land in .emu/showcase/shots and are
// encoded to --out as 1600 px WebP with Chromium's encoder (via Playwright).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { runEmu } from './emu.mjs';
import { scanStories } from './scan.mjs';

// US public domain, except Big Buck Bunny, Sintel, and Tears of Steel (CC BY).
const MOVIES = ['tt0063350', 'tt0017136', 'tt0013442', 'tt0017925', 'tt0015324', 'tt0015864', 'tt0032599', 'tt0056923', 'tt0010323', 'tt0000417', 'tt0014429', 'tt0012349', 'tt0037638', 'tt0055830', 'tt0016220', 'tt1727587', 'tt1254207', 'tt2285752', 'tt0054033', 'tt0052077'];
const SERIES = ['tt0046642', 'tt0052442', 'tt0140738', 'tt0041038', 'tt0043194', 'tt0042093', 'tt1748166'];

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outDir = outIdx >= 0 ? args[outIdx + 1] : path.join('..', 'site', 'img', 'screens');
const only = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
const root = path.join('.emu', 'showcase');
const http = path.join(root, 'http');

async function meta(type, id) {
    const file = path.join(http, 'v3-cinemeta.strem.io', 'meta', type, `${id}.json`);
    if (!fs.existsSync(file)) {
        const res = await fetch(`https://v3-cinemeta.strem.io/meta/${type}/${id}.json`);
        if (!res.ok) throw new Error(`cinemeta ${id}: ${res.status}`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, await res.text());
    }
    const m = JSON.parse(fs.readFileSync(file, 'utf8')).meta;
    const { videos, ...rest } = m;
    return rest;
}

function write(rel, body) {
    const file = path.join(http, ...rel.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body));
}

async function prepare() {
    const movies = [];
    for (const id of MOVIES) movies.push(await meta('movie', id));
    const series = [];
    for (const id of SERIES) series.push(await meta('series', id));
    const rotate = (list, n) => [...list.slice(n), ...list.slice(0, n)];
    const cm = 'cinemeta-catalogs.strem.io/top/catalog';
    write(`${cm}/movie/top.json`, { metas: movies });
    write(`${cm}/movie/imdbRating.json`, { metas: rotate(movies, 7) });
    write(`${cm}/series/top.json`, { metas: series });
    write(`${cm}/series/imdbRating.json`, { metas: rotate(series, 3) });
    for (const name of ['kitsu-anime-trending', 'kitsu-anime-popular']) write(`anime-kitsu.strem.fun/catalog/anime/${name}.json`, { metas: rotate(movies, 11) });
    // brs-engine times out handing a 40-episode meta to the render thread; the
    // screenshot shows a handful, so serve Specials and part of Season 1.
    const full = JSON.parse(fs.readFileSync(path.join(http, 'v3-cinemeta.strem.io', 'meta', 'series', 'tt0046642.json'), 'utf8'));
    full.meta.videos = full.meta.videos.filter((v) => v.season === 0 || (v.season === 1 && v.episode <= 8));
    write('v3-cinemeta.strem.io/meta/series/tt0046642.json', full);
    write('addon.stroku.test/manifest.json', {
        id: 'test.stroku.addon', name: 'Public Domain Archive', version: '1.0.0', description: 'Public-domain films.',
        types: ['movie', 'series'], idPrefixes: ['tt'], resources: ['stream', 'subtitles'],
    });
    const url = 'https://video.stroku.test/clip.mp4';
    write('addon.stroku.test/stream/movie/tt0063350.json', { streams: [
        { name: 'Archive\n4K', title: 'Night of the Living Dead (1968) 4K restoration\n\u{1F464} 214 \u{1F4BE} 18.4 GB', url: `${url}?4k` },
        { name: 'Archive\n1080p', title: 'Night of the Living Dead (1968) 1080p BluRay\n\u{1F464} 860 \u{1F4BE} 6.2 GB', url },
        { name: 'Archive\n720p', title: 'Night of the Living Dead (1968) 720p\n\u{1F464} 1203 \u{1F4BE} 1.4 GB', url: `${url}?720` },
        { name: 'Archive\n480p', title: 'Night of the Living Dead (1968) SD\n\u{1F464} 96 \u{1F4BE} 700 MB', url: `${url}?sd` },
    ] });
}

async function toWebp(page, src, dest, width) {
    const url = 'data:image/png;base64,' + fs.readFileSync(src).toString('base64');
    const webp = await page.evaluate(async ([dataUrl, w]) => {
        const img = new Image();
        img.src = dataUrl;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = Math.round((img.height * w) / img.width);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/webp', 0.86);
    }, [url, width]);
    fs.writeFileSync(dest, Buffer.from(webp.split(',')[1], 'base64'));
}

await prepare();
const stories = scanStories().filter((s) => s.showcase && (!only.length || only.includes(s.name)));
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
let failed = 0;
for (const story of stories) {
    const out = path.join(root, 'shots', story.name);
    fs.rmSync(out, { recursive: true, force: true });
    const steps = story.steps.split(',').filter(Boolean);
    const { errors, shots } = await runEmu({ params: { story: story.name }, steps, out, fixtures: true, overlay: http });
    if (errors.length) {
        failed++;
        console.error(`FAIL ${story.name}: ${errors.join(' | ')}`);
        continue;
    }
    for (const shot of shots) {
        const dest = path.join(outDir, `${story.target}-${path.basename(shot, '.png')}.webp`.toLowerCase());
        await toWebp(page, shot, dest, 1600);
        console.log(`wrote ${dest}`);
    }
}
await browser.close();
if (failed) process.exit(1);
