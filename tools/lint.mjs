// Convention lint. Every rule here is a decision or pitfall that a script can
// check; prose-only rules live in AGENTS.md. Output:
//   file:line: rule-id: message. Fix: what to do.
// Escape hatch for a single line: a comment containing
//   lint-allow: <rule-id> <reason>
// on that line or the line above. Use it rarely; the reason is mandatory.
import fs from 'node:fs';
import path from 'node:path';
import { walk, scanComponents, scanStories, parseComponent } from './scan.mjs';

const icons = new Set(Object.keys(JSON.parse(fs.readFileSync('design/icons.json', 'utf8'))).filter((k) => !k.startsWith('$')));
// "blank" is KListItem's empty icon column, not a file.
icons.add('blank');
const problems = [];

function report(file, line, rule, message, fix) {
    problems.push(`${file.replaceAll('\\', '/')}:${line}: ${rule}: ${message}. Fix: ${fix}`);
}

function allowed(lines, i, rule) {
    const re = new RegExp(`lint-allow:\\s*${rule}\\s+\\S`);
    return re.test(lines[i]) || (i > 0 && re.test(lines[i - 1]));
}

function eachLine(file, fn) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((text, i) => fn(text, i, lines));
    return lines;
}

const KIT = path.join('components', 'kit');
const APP = path.join('components', 'app');
const STORIES = path.join('components', 'stories');
const appFiles = [...walk(APP, '.xml'), ...walk(APP, '.bs'), ...walk(STORIES, '.xml'), ...walk(STORIES, '.bs')];
const allSource = [...walk('components', '.xml'), ...walk('components', '.bs'), ...walk('source', '.bs')];

// Platform nodes the kit wraps. App code composes kit components so the look
// stays in one place (D4, D10).
const RAW_NODES = ['Rectangle', 'Label', 'Poster', 'LayoutGroup', 'RowList', 'MarkupGrid', 'MarkupList', 'LabelList', 'PosterGrid', 'Button', 'ButtonGroup', 'Dialog', 'StandardDialog', 'StandardMessageDialog', 'Keyboard', 'KeyboardDialog', 'MiniKeyboard', 'TextEditBox', 'ScrollingLabel', 'BusySpinner', 'ProgressDialog'];
const rawNodeRe = new RegExp(`<(${RAW_NODES.join('|')})[\\s/>]|CreateObject\\("roSGNode",\\s*"(${RAW_NODES.join('|')})"\\)|createChild\\("(${RAW_NODES.join('|')})"\\)`);

for (const file of appFiles) {
    eachLine(file, (text, i, lines) => {
        const raw = text.match(rawNodeRe);
        if (raw && !allowed(lines, i, 'raw-node')) {
            report(file, i + 1, 'raw-node', `platform node ${raw[1] ?? raw[2] ?? raw[3]} in app code`, 'use a kit component (docs/components.md), or add one to the kit');
        }
        if (/0x[0-9A-Fa-f]{6,8}\b|#[0-9A-Fa-f]{6}\b/.test(text) && !allowed(lines, i, 'raw-color')) {
            report(file, i + 1, 'raw-color', 'literal color in app code', 'use a color token name from docs/tokens.md');
        }
    });
}

for (const file of allSource) {
    const isScene = file.endsWith(path.join('core', 'KScene.bs'));
    eachLine(file, (text, i, lines) => {
        if (file.endsWith('.bs') && /^\s*'/.test(text)) return;
        if (/font:\w+SystemFont|font="font:/.test(text) && !allowed(lines, i, 'system-font')) {
            report(file, i + 1, 'system-font', 'Roku system font', 'use KText with a type variant');
        }
        if (/\.setFocus\(/.test(text) && !isScene && !allowed(lines, i, 'set-focus')) {
            report(file, i + 1, 'set-focus', 'direct setFocus call', 'call kitFocus(node); KScene owns focus (D9)');
        }
        if (/\.focusable\s*=|<field\s+id="focusable"/.test(text) && !allowed(lines, i, 'native-focusable')) {
            report(file, i + 1, 'native-focusable', 'the native `focusable` field does not mark kit focus targets on devices', 'declare <field id="navigable" type="boolean" value="true" /> (D11, D18)');
        }
        const p = text.match(/^\s*print\s+(.*)$/i);
        if (p && !/^"\[(kit|emu|app)\]/.test(p[1].trim()) && !allowed(lines, i, 'print-tag')) {
            report(file, i + 1, 'print-tag', 'untagged print', 'start the message with "[app] ", "[kit] ", or use kitReady()');
        }
        if (/isSubtype\("Group"\)/.test(text) && !file.endsWith('Util.bs') && !allowed(lines, i, 'issubtype-group')) {
            report(file, i + 1, 'issubtype-group', 'isSubtype("Group") is false for a plain Group on devices', 'use kitIsGroup(node)');
        }
        if (/[^A-Za-z]boundingRect\(\)/.test(text) && !allowed(lines, i, 'bounding-rect')) {
            report(file, i + 1, 'bounding-rect', 'boundingRect() is 0 under an invisible ancestor in the emulator', 'measure with localBoundingRect(), or use sceneBoundingRect() for on-screen positions');
        }
        if (/\bcontinue\s+(for|while)\b/i.test(text)) {
            report(file, i + 1, 'continue-loop', '`continue for/while` is not available on older Roku OS', 'restructure with a flag (see Spatial.bs)');
        }
        for (const m of text.matchAll(/\bicon\s*[:=]\s*"([^"]*)"|kitIconUri\("([^"]+)"\)/g)) {
            const name = m[1] ?? m[2];
            if (name && !icons.has(name)) {
                report(file, i + 1, 'icon-missing', `icon "${name}" is not in design/icons.json`, 'add it to design/icons.json and run `npm run icons`');
            }
        }
    });
}

// KList hides rows that are not wholly inside its viewport, so a viewport that
// ends partway through a row hides a row the user expects to see (the series
// episode list showed two of three).
for (const file of walk('components', '.xml')) {
    fs.readFileSync(file, 'utf8').split('\n').forEach((text, i) => {
        if (!/<KList\b/.test(text)) return;
        const num = (k, d) => Number(text.match(new RegExp(`\\b${k}="([0-9.]+)"`))?.[1] ?? d);
        const row = num('rowHeight', 88);
        const gap = num('gap', 12);
        const view = num('viewportHeight', 720);
        const whole = Math.floor((view + gap) / (row + gap));
        // The next row starts one gap below the last whole one.
        const visible = view - whole * (row + gap);
        if (visible > row / 2) report(file, i + 1, 'list-partial-row', `viewport ${view} fits ${whole} rows of ${row}+${gap} and hides a row that is ${Math.round((visible / row) * 100)}% visible`, 'size rowHeight, gap, and viewportHeight so whole rows fit');
    });
}

// God files are how the old app became unmaintainable (D1).
const MAX_LINES = 400;
for (const file of walk('components', '.bs')) {
    const n = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
    if (n > MAX_LINES) report(file, 1, 'file-size', `${n} lines (max ${MAX_LINES})`, 'split by responsibility into components or lib files');
}

// On devices, keys iterated from an AA literal come back lowercased, so a
// camelCase key used as a string (registry, JSON) silently misses.
const bsFiles = [...walk('components', '.bs'), ...walk('source', '.bs')];
const mixedCaseAa = new Set();
for (const file of bsFiles) {
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/^\s*function\s+(\w+)\([^)]*\)[^\n]*\n([\s\S]*?)^\s*end function/gim)) {
        if (/^\s*[a-z]\w*[A-Z]\w*\s*:/m.test(m[2])) mixedCaseAa.add(m[1].toLowerCase());
    }
}
for (const file of bsFiles) {
    eachLine(file, (text, i, lines) => {
        const m = text.match(/^\s*for each \w+ in (\w+)\(\)/i);
        if (m && mixedCaseAa.has(m[1].toLowerCase()) && !allowed(lines, i, 'aa-key-case')) {
            report(file, i + 1, 'aa-key-case', `keys of ${m[1]}() come back lowercased on devices`, 'iterate an array of key strings, or the source\'s own key list (prefsAll)');
        }
    });
}

// Every reusable kit component has docs and a story (D12).
const COMMON_FIELDS = new Set(['width', 'height', 'text', 'title', 'icon', 'uri', 'color', 'radius', 'size', 'tone', 'variant', 'item', 'items', 'focused', 'disabled', 'pressed', 'selected', 'load', 'active', 'params', 'lastFocused', 'focusMemory', 'composite', 'scrollContainer', 'label', 'duration', 'navigable']);
const stories = new Set(scanStories().flatMap((s) => [s.target, ...s.covers]));
for (const c of scanComponents()) {
    if (!c.doc) report(c.file, 1, 'doc-missing', `${c.name} has no @doc comment`, 'add <!-- @doc ... --> above <component>');
    for (const f of c.fields) {
        if (!f.doc && !COMMON_FIELDS.has(f.id)) {
            report(c.file, 1, 'field-doc', `${c.name}.${f.id} is undocumented`, 'add a comment directly above the <field>');
        }
    }
    if (c.group !== 'core' && c.group !== 'lib' && !stories.has(c.name)) {
        report(c.file, 1, 'story-missing', `${c.name} has no story`, `add components/stories/${c.name}Story.xml (npm run new -- story ${c.name})`);
    }
}

// Roku does not run a base component's onKeyEvent for a subclass (the
// emulator does), so a component that handles keys must never be extended.

const keyHandlers = new Set(walk('components', '.bs').filter((f) => /^\s*function\s+onKeyEvent\b/im.test(fs.readFileSync(f, 'utf8'))).map((f) => path.basename(f, '.bs')));
for (const f of walk('components', '.xml')) {
    const c = parseComponent(f);
    if (c && keyHandlers.has(c.extends)) {
        report(f, 1, 'extends-key-handler', `${c.name} extends ${c.extends}, which defines onKeyEvent`, 'compose it as a child instead, or move key handling out of the base');
    }
}

// findNode searches depth first, so an id that an earlier child component
// already uses inside itself resolves to that inner node (a KBox "fill" once
// stole the slider's fill bar).
const elements = new Map();
for (const f of walk('components', '.xml')) {
    const c = parseComponent(f);
    const body = fs.readFileSync(f, 'utf8').match(/<children>([\s\S]*)<\/children>/);
    if (c && body) elements.set(c.name, { file: f, list: [...body[1].matchAll(/<(\w+)\b([^>]*)>/g)].map((m) => ({ tag: m[1], id: m[2].match(/\bid="([^"]+)"/)?.[1] })) });
}
const innerIds = new Map();
function idsInside(name, seen = new Set()) {
    if (innerIds.has(name)) return innerIds.get(name);
    const ids = new Set();
    if (elements.has(name) && !seen.has(name)) {
        seen.add(name);
        for (const e of elements.get(name).list) {
            if (e.id) ids.add(e.id);
            for (const id of idsInside(e.tag, seen)) ids.add(id);
        }
    }
    innerIds.set(name, ids);
    return ids;
}
for (const [, { file, list }] of elements) {
    const shadowed = new Set();
    for (const e of list) {
        if (e.id && shadowed.has(e.id)) report(file, 1, 'id-shadowed', `id "${e.id}" is also used inside an earlier child component, so findNode("${e.id}") finds that one`, 'rename this node');
        for (const id of idsInside(e.tag)) shadowed.add(id);
    }
}

// Every UI string ships in all six languages (parity section 8); kitTr's
// English fallback is for add-on content, not for forgotten keys.
const enKeys = Object.keys(JSON.parse(fs.readFileSync('design/i18n/en.json', 'utf8')));
for (const f of fs.readdirSync('design/i18n').filter((n) => n.endsWith('.json') && n !== 'en.json')) {
    const other = JSON.parse(fs.readFileSync(path.join('design/i18n', f), 'utf8'));
    const missing = enKeys.filter((k) => !(k in other));
    if (missing.length) report(path.join('design/i18n', f), 1, 'i18n-missing', `${missing.length} key(s) not translated: ${missing.slice(0, 5).join(', ')}`, 'add them to that file');
}

// Stories must target something that exists.
const allComponents = new Set(walk('components', '.xml').map((f) => parseComponent(f)?.name).filter(Boolean));
for (const s of scanStories()) {
    for (const name of [s.target, ...s.covers]) {
        if (!allComponents.has(name)) report(s.file, 1, 'story-target', `no component named ${name}`, 'rename the story or fix its @covers list');
    }
    if (!s.steps.startsWith('wait:')) report(s.file, 1, 'story-steps', 'story steps must start with a wait:<marker>', 'begin @steps with wait:ready');
}

if (problems.length) {
    console.error(problems.join('\n'));
    console.error(`lint: ${problems.length} problem(s)`);
    process.exit(1);
}
console.log('lint: clean');
