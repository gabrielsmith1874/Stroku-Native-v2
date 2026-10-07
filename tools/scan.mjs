// Reads component metadata straight from the XML so docs, the story registry,
// and lint rules all derive from one place.
//
// Conventions (enforced by tools/lint.mjs):
//   <!-- @doc One or two sentences. -->      first @doc comment = component description
//   <!-- Field description. -->              comment directly above a <field> documents it
//   components/stories/<Name>Story.xml       story for kit component <Name>
//   components/stories/<Name>__<Variant>Story.xml  another state of <Name>
//   <!-- @steps wait:ready,shot:default -->  emulator script for the story's goldens
//   <!-- @covers KBox,KFocusRing -->          other kit components the story exercises
//   <!-- @showcase -->                        website screenshot (tools/showcase.mjs), not a golden
import fs from 'node:fs';
import path from 'node:path';

export const KIT_DIR = path.join('components', 'kit');
export const STORY_DIR = path.join('components', 'stories');

export function walk(dir, ext) {
    if (!fs.existsSync(dir)) return [];
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(p, ext));
        else if (p.endsWith(ext)) out.push(p);
    }
    return out.sort();
}

export function parseComponent(file) {
    const xml = fs.readFileSync(file, 'utf8');
    const head = xml.match(/<component\s+name="([^"]+)"(?:\s+extends="([^"]+)")?/);
    if (!head) return null;
    const doc = xml.match(/<!--\s*@doc\s+([\s\S]*?)-->/)?.[1].replace(/\s+/g, ' ').trim() ?? '';
    const steps = xml.match(/<!--\s*@steps\s+([\s\S]*?)-->/)?.[1].replace(/\s+/g, '') ?? '';
    const showcase = /<!--\s*@showcase\s*-->/.test(xml);
    const covers = (xml.match(/<!--\s*@covers\s+([\s\S]*?)-->/)?.[1] ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    const iface = xml.match(/<interface>([\s\S]*?)<\/interface>/)?.[1] ?? '';
    const fields = [];
    const functions = [];
    const re = /(?:<!--([\s\S]*?)-->\s*)?<(field|function)\s+([^>]*?)\/?>/g;
    let m;
    while ((m = re.exec(iface))) {
        const attrs = Object.fromEntries([...m[3].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
        if (m[2] === 'function') functions.push(attrs.name);
        else
            fields.push({
                id: attrs.id,
                type: attrs.type ?? (attrs.alias ? 'alias' : ''),
                value: attrs.value,
                alwaysNotify: attrs.alwaysNotify,
                doc: m[1]?.replace(/\s+/g, ' ').trim(),
            });
    }
    return { file, name: head[1], extends: head[2] ?? 'Node', doc, steps, covers, showcase, fields, functions };
}

export function scanComponents() {
    const storyFor = new Map();
    for (const s of scanStories()) for (const n of [s.target, ...s.covers]) if (!storyFor.has(n)) storyFor.set(n, s.component);
    return walk(KIT_DIR, '.xml')
        .map(parseComponent)
        .filter(Boolean)
        .map((c) => ({
            ...c,
            group: path.basename(path.dirname(c.file)),
            story: storyFor.get(c.name) ?? null,
        }))
        .sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
}

export function scanStories() {
    return walk(STORY_DIR, '.xml')
        .map(parseComponent)
        .filter((c) => c && c.name.endsWith('Story'))
        .map((c) => {
            const name = c.name.slice(0, -'Story'.length);
            const targetName = name.split('__')[0];
            const target = walk(KIT_DIR, '.xml').find((f) => path.basename(f, '.xml') === targetName);
            return {
                name,
                target: targetName,
                component: c.name,
                group: target ? path.basename(path.dirname(target)) : 'app',
                steps: c.steps || 'wait:ready,shot:default',
                covers: c.covers,
                showcase: c.showcase,
                file: c.file,
            };
        });
}
