// Network fixtures for the emulator harness (D13). Maps real request URLs to
// local responses so goldens are deterministic and offline.
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const FONT = path.resolve('fonts', 'InterDisplay-Bold.ttf');
const artCache = new Map();

// Returns {status, contentType, body} for a fixture URL, or null when the URL
// has no fixture (the harness then fails the run).
export function fixtureResponse(rawUrl) {
    const url = new URL(rawUrl);
    // Recorded responses: tests/fixtures/http/<host>/<decoded path>.
    const file = path.join('tests', 'fixtures', 'http', url.host, ...decodeURIComponent(url.pathname).split('/').filter(Boolean));
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        const type = file.endsWith('.json') ? 'application/json' : file.endsWith('.srt') ? 'text/plain' : 'application/octet-stream';
        return { status: 200, contentType: type, body: fs.readFileSync(file) };
    }
    if (url.host === 'fixtures.stroku.test') {
        const m = url.pathname.match(/^\/art\/(poster|backdrop)\/([\w-]+)\.png$/);
        if (!m) return null;
        return { status: 200, contentType: 'image/png', body: art(m[1], m[2], url.searchParams.get('title') ?? '') };
    }
    return null;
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
