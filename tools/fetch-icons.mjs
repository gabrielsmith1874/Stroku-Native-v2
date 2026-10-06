// Vendors every icon listed in design/icons.json into design/icons/<name>.svg.
// Icons are committed so `npm run gen` is offline and reproducible; only run this
// after adding or changing an entry.
import fs from 'node:fs';
import path from 'node:path';

const manifest = JSON.parse(fs.readFileSync('design/icons.json', 'utf8'));
const outDir = path.join('design', 'icons');
fs.mkdirSync(outDir, { recursive: true });

const wanted = new Set();
for (const [name, id] of Object.entries(manifest)) {
    if (name.startsWith('$')) continue;
    wanted.add(`${name}.svg`);
    const file = path.join(outDir, `${name}.svg`);
    const [prefix, icon] = id.split(':');
    const res = await fetch(`https://api.iconify.design/${prefix}/${icon}.svg`);
    if (!res.ok) throw new Error(`${name}: ${id} -> HTTP ${res.status}`);
    const svg = await res.text();
    if (!svg.startsWith('<svg')) throw new Error(`${name}: ${id} did not return an SVG`);
    fs.writeFileSync(file, svg);
    console.log(`icon ${name} <- ${id}`);
}

for (const file of fs.readdirSync(outDir)) {
    if (!wanted.has(file)) {
        fs.rmSync(path.join(outDir, file));
        console.log(`removed stale ${file}`);
    }
}
