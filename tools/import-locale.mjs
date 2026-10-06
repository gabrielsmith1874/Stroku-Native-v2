// One-off import of the old app's translation tables (Stroku-Native
// components/Locale.brs) into design/i18n/<lang>.json. Kept so the import can
// be re-run or audited; day-to-day edits go straight to the JSON files.
//
//   node tools/import-locale.mjs ../Stroku-Native/components/Locale.brs
import fs from 'node:fs';

const src = process.argv[2];
if (!src) throw new Error('usage: node tools/import-locale.mjs <path to Locale.brs>');
const text = fs.readFileSync(src, 'utf8');
const codes = { English: 'en', Spanish: 'es', French: 'fr', German: 'de', Italian: 'it', Portuguese: 'pt' };

for (const [name, code] of Object.entries(codes)) {
    const start = text.indexOf(`function LocaleStrings${name}()`);
    if (start < 0) throw new Error(`no table for ${name}`);
    const end = text.indexOf('end function', start);
    const body = text.slice(start, end);
    const table = {};
    for (const m of body.matchAll(/^\s*"([^"]+)":\s*"((?:[^"]|"")*)"\s*$/gm)) table[m[1]] = m[2].replaceAll('""', '"');
    const sorted = Object.fromEntries(Object.entries(table).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(`design/i18n/${code}.json`, JSON.stringify(sorted, null, 2) + '\n');
    console.log(`${code}: ${Object.keys(sorted).length} strings`);
}
