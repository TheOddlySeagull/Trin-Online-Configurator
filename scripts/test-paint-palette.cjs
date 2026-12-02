// Run with: node scripts/test-paint-palette.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const paintPalette = JSON.parse(fs.readFileSync('paint_palette.json', 'utf8'));
for (const [section, priceFields] of Object.entries({
    factoryColors: ['price'],
    factoryWraps: ['price'],
    factoryWoods: ['exterior_price', 'interior_price'],
})) {
    const entries = paintPalette[section];
    assert.ok(Array.isArray(entries) && entries.length > 0, `Missing ${section}`);
    assert.equal(new Set(entries.map(entry => entry.name)).size, entries.length,
        `Duplicate names in ${section}`);
    for (const entry of entries) {
        assert.ok(typeof entry.name === 'string' && entry.name.trim(), `Invalid name in ${section}`);
        for (const field of priceFields) {
            assert.ok(Number.isFinite(entry[field]) && entry[field] >= 0,
                `Invalid ${field} on ${entry.name}`);
        }
        if (section === 'factoryColors') {
            assert.match(entry.hex, /^#[0-9a-f]{6}$/i, `Invalid hex on ${entry.name}`);
        } else {
            assert.ok(/^https:\/\//.test(entry.texture), `Invalid texture on ${entry.name}`);
        }
    }
}

// The legacy API of data.js is still usable by paint selectors and saved vehicles.
const source = fs.readFileSync('data.js', 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');
const context = vm.createContext({ paintPalette, console: { log() {} } });
vm.runInContext(source, context, { filename: 'data.js' });
const count = name => vm.runInContext(name + '.length', context);
for (const section of ['factoryColors', 'factoryWraps', 'factoryWoods']) {
    assert.equal(count(section), paintPalette[section].length);
}
assert.equal(context.get_body_texture_type('Glacier White'), 'Paint');
assert.equal(context.get_body_texture_type('Carbon Fiber'), 'Wrap');
assert.equal(context.get_body_texture_type('Dark Walnut'), 'Wood');
assert.equal(context.get_texture('Glacier White', 'Paint').hex,
    paintPalette.factoryColors[0].hex);
console.log('PASS: JSON palette structure, unique finishes, prices, and data.js compatibility');
