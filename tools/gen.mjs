// Generates every derived artifact from the design spec and the source tree.
//
//   gen/          (gitignored, rebuilt on every build)
//     components/kit/gen/Theme.bs        token tables as BrightScript
//     components/app/gen/Links.bs        appLinks() from design/links.json
//     images/qr/<key>.png                QR codes for the links listed in links.qr
//     components/kit/gen/Stories.bs      story registry scanned from components/stories
//     images/kit/shape/*.9.png           rounded fills, rings, shadows, corner masks
//     images/kit/*.png                   gradients, spinner
//     images/kit/icons/*.png             icons rendered from design/icons/*.svg
//   docs/         (committed; `--check` fails when they are stale)
//     tokens.md, components.md
//
//   node tools/gen.mjs           write everything
//   node tools/gen.mjs --check   also fail if committed docs differ from a fresh render
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { Resvg } from '@resvg/resvg-js';
import QRCode from 'qrcode';
import { scanComponents, scanStories } from './scan.mjs';
import { loadI18n, localeSource, i18nDoc } from './gen-i18n.mjs';

const tokens = JSON.parse(fs.readFileSync('design/tokens.json', 'utf8'));
const links = JSON.parse(fs.readFileSync('design/links.json', 'utf8'));
const icons = Object.keys(JSON.parse(fs.readFileSync('design/icons.json', 'utf8'))).filter((k) => !k.startsWith('$'));

const GEN = 'gen';
const SHAPES = path.join(GEN, 'images', 'kit', 'shape');
const ICONS = path.join(GEN, 'images', 'kit', 'icons');
const KITGEN = path.join(GEN, 'components', 'kit', 'gen');

export function shapeRadii() {
    const r = new Set([0, 4, ...Object.values(tokens.radius)]);
    for (const [k, h] of Object.entries(tokens.control)) if (!k.startsWith('$')) r.add(h / 2);
    return [...r].sort((a, b) => a - b);
}

// The focus ring hugs a shape of radius r from `ringGap` px away, so its own
// radius grows by gap + width.
export function ringSpecs() {
    const { ringWidth, ringGap } = tokens.focus;
    const specs = new Map();
    for (const r of shapeRadii()) {
        specs.set(`${r}-2`, { r, w: 2 });
        const fr = r === 0 ? 0 : r + ringGap + ringWidth;
        specs.set(`${fr}-${ringWidth}`, { r: fr, w: ringWidth });
    }
    return [...specs.values()];
}

function main() {
    const check = process.argv.includes('--check');
    fs.rmSync(GEN, { recursive: true, force: true });
    for (const d of [SHAPES, ICONS, KITGEN]) fs.mkdirSync(d, { recursive: true });

    // FHD set, and an HD set at 2/3 size for 720p devices, where Roku scales
    // this FHD-only app down (D3, D22). File names keep the FHD radius.
    writeShapes(SHAPES, 1);
    writeShapes(path.join(SHAPES, 'hd'), 2 / 3);

    for (const dir of ['toBottom', 'toTop', 'toRight', 'toLeft']) writeGradient(path.join(GEN, 'images', 'kit', `grad-${dir}.png`), dir);
    writeSpinner(path.join(GEN, 'images', 'kit', 'spinner.png'));
    writeChannelArt();
    for (const name of icons) writeIcon(name);
    for (const key of links.qr) writeQr(path.join(GEN, 'images', 'qr', `${key}.png`), links[key]);

    const stories = scanStories();
    fs.writeFileSync(path.join(KITGEN, 'Theme.bs'), themeSource());
    fs.writeFileSync(path.join(KITGEN, 'Stories.bs'), storiesSource(stories));
    const i18n = loadI18n();
    fs.writeFileSync(path.join(KITGEN, 'Locale.bs'), localeSource(i18n));
    const appGen = path.join(GEN, 'components', 'app', 'gen');
    fs.mkdirSync(appGen, { recursive: true });
    fs.writeFileSync(path.join(appGen, 'Links.bs'), linksSource());

    const docs = { 'docs/tokens.md': tokensDoc(), 'docs/components.md': componentsDoc(scanComponents()), 'docs/i18n.md': i18nDoc(i18n) };
    let stale = [];
    for (const [file, content] of Object.entries(docs)) {
        const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
        if (current !== content) {
            if (check) stale.push(file);
            else {
                fs.mkdirSync(path.dirname(file), { recursive: true });
                fs.writeFileSync(file, content);
            }
        }
    }
    if (stale.length) {
        console.error(`Stale generated docs (run \`npm run gen\`): ${stale.join(', ')}`);
        process.exit(1);
    }
    console.log(`gen: ${shapeRadii().length} radii, ${icons.length} icons, ${stories.length} stories`);
}

// ---------------------------------------------------------------- raster helpers

const SS = 4; // supersampling per axis for antialiasing
// Width of a 9-patch's stretchable middle. A 2 px middle let bilinear
// filtering blend in the transparent marker border, so large stretched boxes
// faded toward one edge.
const STRETCH = 8;

// Fill, mask, ring, and shadow 9-patches with geometry multiplied by `scale`.
function writeShapes(dir, scale) {
    fs.mkdirSync(dir, { recursive: true });
    const px = (v) => Math.round(v * scale);
    const stretch = Math.max(2, px(STRETCH));
    for (const r of shapeRadii()) {
        const sr = r * scale;
        writePatch(path.join(dir, `fill-${r}.9.png`), px(r), (x, y, s) => roundRectCoverage(x, y, s, s, sr), stretch);
        writePatch(path.join(dir, `mask-${r}.9.png`), px(r), (x, y, s) => 1 - roundRectCoverage(x, y, s, s, sr), stretch);
        writeShadow(path.join(dir, `shadow-${r}.9.png`), sr, tokens.shadow.blur * scale, stretch);
    }
    for (const { r, w } of ringSpecs()) {
        const sr = r * scale;
        const sw = Math.max(1, w * scale);
        writePatch(path.join(dir, `ring-${r}-${w}.9.png`), px(Math.max(r, w)), (x, y, s) =>
            roundRectCoverage(x, y, s, s, sr) - roundRectCoverage(x - sw, y - sw, s - 2 * sw, s - 2 * sw, Math.max(0, sr - sw)),
        stretch);
    }
}

function roundRectCoverage(px, py, w, h, r) {
    let hit = 0;
    for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
            const x = px + (sx + 0.5) / SS;
            const y = py + (sy + 0.5) / SS;
            if (x < 0 || y < 0 || x > w || y > h) continue;
            const cx = Math.min(Math.max(x, r), w - r);
            const cy = Math.min(Math.max(y, r), h - r);
            if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) hit++;
        }
    }
    return hit / (SS * SS);
}

// A 9-patch whose fixed corners are `corner` px and whose stretchable middle is
// `stretch` px. White RGB everywhere so blendColor can tint it to any token.
function writePatch(file, corner, coverage, stretch = STRETCH) {
    const inner = corner * 2 + stretch;
    const png = new PNG({ width: inner + 2, height: inner + 2 });
    png.data.fill(0);
    for (let y = 0; y < inner; y++) {
        for (let x = 0; x < inner; x++) {
            const a = Math.max(0, Math.min(1, coverage(x, y, inner)));
            setPx(png, x + 1, y + 1, 255, 255, 255, Math.round(a * 255));
        }
    }
    markStretch(png, corner + 1, corner + stretch);
    fs.writeFileSync(file, PNG.sync.write(png));
}

function markStretch(png, from, to) {
    for (let i = from; i <= to; i++) {
        setPx(png, i, 0, 0, 0, 0, 255);
        setPx(png, 0, i, 0, 0, 0, 255);
    }
}

function setPx(png, x, y, r, g, b, a) {
    const i = (png.width * y + x) << 2;
    png.data[i] = r;
    png.data[i + 1] = g;
    png.data[i + 2] = b;
    png.data[i + 3] = a;
}

// Soft shadow as a blurred rounded rect. The 9-patch draws `blur` px outside
// the box on every side; KBox offsets it by -blur and adds 2*blur to its size.
function writeShadow(file, r, blur, stretch) {
    const corner = Math.round(r + blur * 2);
    const inner = corner * 2 + stretch;
    const png = new PNG({ width: inner + 2, height: inner + 2 });
    png.data.fill(0);
    for (let y = 0; y < inner; y++) {
        for (let x = 0; x < inner; x++) {
            const d = roundRectDistance(x + 0.5 - blur, y + 0.5 - blur, inner - 2 * blur, inner - 2 * blur, r);
            const t = Math.min(1, Math.max(0, 1 - (d + blur * 0.15) / blur));
            const a = t * t * (3 - 2 * t);
            setPx(png, x + 1, y + 1, 255, 255, 255, Math.round(a * 255));
        }
    }
    markStretch(png, corner + 1, corner + stretch);
    fs.writeFileSync(file, PNG.sync.write(png));
}

function roundRectDistance(x, y, w, h, r) {
    const cx = Math.min(Math.max(x, r), w - r);
    const cy = Math.min(Math.max(y, r), h - r);
    return Math.max(0, Math.hypot(x - cx, y - cy) - r);
}

// Alpha ramp with an ease-in-out curve, which reads as a softer scrim than a
// linear one. `dir` names the fully opaque edge. One file per direction because
// negative Poster scale (mirroring) is not dependable on devices.
function writeGradient(file, dir) {
    const len = 256;
    const vertical = dir === 'toBottom' || dir === 'toTop';
    const png = new PNG({ width: vertical ? 4 : len, height: vertical ? len : 4 });
    for (let i = 0; i < len; i++) {
        let t = i / (len - 1);
        if (dir === 'toTop' || dir === 'toLeft') t = 1 - t;
        const a = Math.round(255 * (t * t * (3 - 2 * t)));
        for (let j = 0; j < 4; j++) {
            if (vertical) setPx(png, j, i, 255, 255, 255, a);
            else setPx(png, i, j, 255, 255, 255, a);
        }
    }
    fs.writeFileSync(file, PNG.sync.write(png));
}

function writeSpinner(file) {
    const s = 96;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 24 24"><path fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" d="M12 3a9 9 0 1 0 9 9"/></svg>`;
    fs.writeFileSync(file, new Resvg(svg, { fitTo: { mode: 'width', value: s } }).render().asPng());
}

// Dark modules on white with a 3-module quiet zone: phone cameras need the
// light border, so the code ignores the app's dark palette.
function writeQr(file, text) {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const quiet = 3;
    const scale = 12;
    const size = (modules.size + quiet * 2) * scale;
    const png = new PNG({ width: size, height: size });
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const mx = Math.floor(x / scale) - quiet;
            const my = Math.floor(y / scale) - quiet;
            const dark = mx >= 0 && my >= 0 && mx < modules.size && my < modules.size && modules.get(my, mx);
            const i = (y * size + x) * 4;
            png.data[i] = dark ? 11 : 255;
            png.data[i + 1] = dark ? 10 : 255;
            png.data[i + 2] = dark ? 24 : 255;
            png.data[i + 3] = 255;
        }
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, PNG.sync.write(png));
}

function linksSource() {
    const entries = Object.entries(links).filter(([k]) => !k.startsWith('$') && k !== 'qr');
    return `' Generated from design/links.json by tools/gen.mjs. Do not edit.
function appLinks() as object
    return {
${entries.map(([k, v]) => `        ${k}: "${v}"`).join(',\n')}
    }
end function
`;
}

// Home-screen poster, splash, and in-app logo, all composed from the brand
// tile in design/brand/logo.png (square, full bleed) with rounded corners.
function writeChannelArt() {
    const dir = path.join(GEN, 'images', 'channel');
    const brandDir = path.join(GEN, 'images', 'brand');
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(brandDir, { recursive: true });
    const logo = `data:image/png;base64,${fs.readFileSync(path.join('design', 'brand', 'logo.png')).toString('base64')}`;
    const font = path.resolve('fonts', 'InterDisplay-Bold.ttf');
    const render = (svg) =>
        new Resvg(svg, { font: { fontFiles: [font], loadSystemFonts: false, defaultFontFamily: 'Inter Display' } }).render().asPng();
    const tile = (x, y, size) =>
        `<clipPath id="c"><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.22}"/></clipPath>` +
        `<image href="${logo}" x="${x}" y="${y}" width="${size}" height="${size}" clip-path="url(#c)"/>`;
    const art = (w, h, mark, text) => {
        const gap = mark * 0.22;
        const x = w / 2 - (mark + gap + text * 2.55) / 2;
        const y = (h - mark) / 2;
        return render(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}">
  <defs><radialGradient id="g" cx="0.3" cy="0.25" r="0.9"><stop offset="0" stop-color="${tokens.color.accent.slice(0, 7)}" stop-opacity="0.28"/><stop offset="1" stop-color="${tokens.color.bg}" stop-opacity="0"/></radialGradient></defs>
  <rect width="100%" height="100%" fill="${tokens.color.bg}"/><rect width="100%" height="100%" fill="url(#g)"/>
  ${tile(x, y, mark)}
  <text x="${x + mark + gap}" y="${y + mark * 0.7}" font-family="Inter Display" font-weight="700" font-size="${text}" fill="white">Stroku</text>
</svg>`);
    };
    fs.writeFileSync(path.join(dir, 'poster_fhd.png'), art(540, 405, 130, 76));
    fs.writeFileSync(path.join(dir, 'poster_hd.png'), art(290, 218, 70, 41));
    fs.writeFileSync(path.join(dir, 'splash_fhd.png'), art(1920, 1080, 200, 118));
    fs.writeFileSync(path.join(dir, 'splash_hd.png'), art(1280, 720, 134, 79));
    fs.writeFileSync(path.join(brandDir, 'logo.png'), render(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">${tile(0, 0, 128)}</svg>`));
}

function writeIcon(name) {
    const svg = fs.readFileSync(path.join('design', 'icons', `${name}.svg`), 'utf8').replaceAll('currentColor', 'white');
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: 96 }, background: 'rgba(0,0,0,0)' }).render().asPng();
    fs.writeFileSync(path.join(ICONS, `${name}.png`), png);
}

// ---------------------------------------------------------------- source emitters

const HEADER = "' GENERATED by tools/gen.mjs from design/. Do not edit.\n";

function color(hex) {
    const h = hex.replace('#', '').toUpperCase();
    return `0x${h.length === 6 ? h + 'FF' : h}`;
}

function aaLiteral(obj, indent = '        ') {
    const lines = Object.entries(obj)
        .filter(([k]) => !k.startsWith('$'))
        .map(([k, v]) => `${indent}    ${JSON.stringify(k)}: ${brsValue(v, indent + '    ')}`);
    return `{\n${lines.join(',\n')}\n${indent}}`;
}

function brsValue(v, indent) {
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
    if (typeof v === 'string') return JSON.stringify(v);
    if (Array.isArray(v)) return `[${v.map((x) => brsValue(x, indent)).join(', ')}]`;
    return aaLiteral(v, indent);
}

function themeSource() {
    const colors = Object.fromEntries(Object.entries(tokens.color).map(([k, v]) => [k, color(v)]));
    const fonts = {};
    for (const [k, v] of Object.entries(tokens.font.variants)) fonts[k] = { uri: tokens.font.files[v.file], size: v.size };
    const t = {
        color: colors,
        space: tokens.space,
        radius: tokens.radius,
        control: tokens.control,
        font: fonts,
        motion: tokens.motion,
        focus: tokens.focus,
        shadow: tokens.shadow,
        layout: tokens.layout,
        shapeRadii: shapeRadii(),
        icons,
    };
    return `${HEADER}
' Token tables, built once per component scope. Read through kitTheme().
function kitTheme() as object
    if m.kitThemeCache = invalid
        m.kitThemeCache = ${aaLiteral(t, '        ')}
    end if
    return m.kitThemeCache
end function
`;
}

function storiesSource(stories) {
    const items = stories.map((s) => `        { "name": ${JSON.stringify(s.name)}, "component": ${JSON.stringify(s.component)}, "group": ${JSON.stringify(s.group)} }`);
    return `${HEADER}
' Every component under components/stories, in display order.
function kitStories() as object
    return [
${items.join(',\n')}
    ]
end function
`;
}

function tokensDoc() {
    const rows = (obj, fmt = (v) => `\`${v}\``) =>
        Object.entries(obj)
            .filter(([k]) => !k.startsWith('$'))
            .map(([k, v]) => `| \`${k}\` | ${fmt(v)} |`)
            .join('\n');
    const fonts = Object.fromEntries(Object.entries(tokens.font.variants).map(([k, v]) => [k, `${v.file} ${v.size}px`]));
    return `<!-- GENERATED by tools/gen.mjs from design/tokens.json. Do not edit. -->
# Design tokens

Read in BrightScript through \`kitTheme()\`. Edit \`design/tokens.json\`, then run \`npm run gen\`.

## Color (\`kitTheme().color\`)

| Token | Value |
| --- | --- |
${rows(tokens.color)}

## Space (\`kitTheme().space\`)

| Token | px |
| --- | --- |
${rows(tokens.space)}

## Radius (\`kitTheme().radius\`)

| Token | px |
| --- | --- |
${rows(tokens.radius)}

Generated shape radii: ${shapeRadii().join(', ')}. \`KBox\` snaps any other radius to the nearest one.

## Control heights (\`kitTheme().control\`)

| Token | px |
| --- | --- |
${rows(tokens.control)}

## Type (\`KText.variant\`)

| Variant | Font |
| --- | --- |
${rows(fonts, (v) => v)}

## Motion, focus, shadow

| Token | Value |
| --- | --- |
${rows(Object.fromEntries(Object.entries({ ...prefix('motion', tokens.motion), ...prefix('focus', tokens.focus), ...prefix('shadow', tokens.shadow) }))) }

## Icons (\`KIcon.icon\`)

${icons.map((i) => `\`${i}\``).join(', ')}
`;
}

function prefix(p, obj) {
    return Object.fromEntries(Object.entries(obj).filter(([k]) => !k.startsWith('$')).map(([k, v]) => [`${p}.${k}`, v]));
}

function componentsDoc(components) {
    const sections = components.map((c) => {
        const fields = c.fields.length
            ? `| Field | Type | Default | Description |\n| --- | --- | --- | --- |\n${c.fields
                  .map((f) => `| \`${f.id}\` | ${f.type} | ${f.value === undefined ? '' : `\`${f.value}\``} | ${f.doc ?? ''} |`)
                  .join('\n')}`
            : '_No public fields._';
        const fns = c.functions.length ? `\n\nFunctions: ${c.functions.map((f) => `\`${f}()\``).join(', ')}` : '';
        return `### ${c.name}\n\n${c.doc}\n\nExtends \`${c.extends}\`. Story: ${c.story ? `\`${c.story}\`` : '_none_'}.\n\n${fields}${fns}`;
    });
    const groups = [...new Set(components.map((c) => c.group))];
    const toc = groups.map((g) => `- **${g}**: ${components.filter((c) => c.group === g).map((c) => c.name).join(', ')}`).join('\n');
    return `<!-- GENERATED by tools/gen.mjs from components/kit/**/*.xml. Do not edit. -->
# Kit components

${toc}

${sections.join('\n\n')}
`;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) main();
