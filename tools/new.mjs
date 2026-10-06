// Scaffolds units in house style so new code starts from the conventions, not
// from whichever neighbor an agent happened to open.
//
//   npm run new -- component KChip controls   kit component + story
//   npm run new -- story KChip                story for an existing component
//   npm run new -- screen DetailsScreen       app screen + story
import fs from 'node:fs';
import path from 'node:path';

const [kind, name, group = 'controls'] = process.argv.slice(2);
const GROUPS = ['primitives', 'controls', 'collections', 'cards', 'core'];

function write(file, content) {
    if (fs.existsSync(file)) {
        console.error(`exists: ${file}`);
        process.exit(1);
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    console.log(`created ${file.replaceAll('\\', '/')}`);
}

function story(target, base = 'Group', marker = 'ready') {
    write(
        path.join('components', 'stories', `${target}Story.xml`),
        `<?xml version="1.0" encoding="utf-8"?>
<!-- @steps wait:${marker},shot:default -->
<component name="${target}Story" extends="${base}">
${base === 'Group' ? `    <children>
        <KText text="${target}" variant="h1" translation="[120, 80]" />
        <${target} translation="[120, 200]" />
    </children>
` : ''}</component>
`,
    );
}

if (!/^[A-Z]\w+$/.test(name ?? '')) {
    console.error('usage: npm run new -- <component|story|screen> <PascalName> [group]');
    process.exit(1);
}

if (kind === 'component') {
    if (!name.startsWith('K')) {
        console.error('kit component names start with K');
        process.exit(1);
    }
    if (!GROUPS.includes(group)) {
        console.error(`group must be one of: ${GROUPS.join(', ')}`);
        process.exit(1);
    }
    const dir = path.join('components', 'kit', group);
    write(
        path.join(dir, `${name}.xml`),
        `<?xml version="1.0" encoding="utf-8"?>
<!-- @doc TODO: one or two sentences on what ${name} is and when to use it. -->
<component name="${name}" extends="Group">
    <interface>
        <!-- TODO: describe this field. -->
        <field id="text" type="string" value="" onChange="layout" />
    </interface>
    <children>
        <KBox id="bg" />
        <KText id="label" variant="label" />
    </children>
</component>
`,
    );
    write(
        path.join(dir, `${name}.bs`),
        `import "pkg:/components/kit/lib/Kit.bs"

sub init()
    m.bg = m.top.findNode("bg")
    m.label = m.top.findNode("label")
    layout()
end sub

sub layout()
    m.label.text = m.top.text
end sub
`,
    );
    story(name);
} else if (kind === 'story') {
    story(name);
} else if (kind === 'screen') {
    if (!name.endsWith('Screen')) {
        console.error('screen names end with Screen');
        process.exit(1);
    }
    const dir = path.join('components', 'app', 'screens');
    write(
        path.join(dir, `${name}.xml`),
        `<?xml version="1.0" encoding="utf-8"?>
<!-- @doc TODO: what this screen shows. -->
<component name="${name}" extends="KScreen">
    <children>
        <KText id="title" text="${name}" variant="h1" translation="[176, 96]" />
    </children>
</component>
`,
    );
    write(
        path.join(dir, `${name}.bs`),
        `import "pkg:/components/kit/lib/Kit.bs"

sub init()
    m.top.observeField("active", "onActive")
end sub

' Build and focus here: the screen is in the scene only once active.
sub onActive()
    if not m.top.active then return
    kitReady("${name[0].toLowerCase() + name.slice(1)}")
end sub
`,
    );
    story(name, name, name[0].toLowerCase() + name.slice(1));
} else {
    console.error(`unknown kind "${kind}"`);
    process.exit(1);
}
console.log('next: fill the TODOs, then npm run gen && npm run verify -- --fast');
