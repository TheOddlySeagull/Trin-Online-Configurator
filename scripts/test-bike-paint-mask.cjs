// Run with: node scripts/test-bike-paint-mask.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Execute the real browser mask function with already-decoded image data.
const source = fs.readFileSync('bike_configurator.js', 'utf8');
const context = vm.createContext({ pixels: image => image });
vm.runInContext(source.slice(source.indexOf('function separatePaint('),
    source.indexOf('async function applyFinish(')), context);
const image = values => ({ width: values.length, height: 1, data: values.flat() });
const white = [255, 255, 255, 255];
const basket = [239, 239, 239, 255];
const pedal = [69, 69, 69, 255];
const transparent = [255, 255, 255, 0];
const variants = [
    image([white, basket, pedal, transparent, basket]),
    image([[255,137,137,255], basket, pedal, [0,0,0,255], basket]),
    image([[138,186,241,255], [210,210,210,255], [30,30,30,255], [0,0,0,255], [0,0,0,0]]),
    image([[145,208,182,255], basket, [30,30,30,255], [0,0,0,255], basket]),
    image([[40,40,40,255], basket, pedal, [0,0,0,255], basket]),
];
const mask = context.separatePaint(variants);
assert.deepEqual(Array.from(mask.changed), [1,0,0,0,0]);
assert.equal(mask.count, 1);
assert.equal(mask.reference, 255);
assert.throws(() => context.separatePaint([variants[0]]), /reference variants/);
assert.throws(() => context.separatePaint([variants[0], image([white])]), /mismatched/);
assert.throws(() => context.separatePaint([variants[0], variants[0]]), /No paintable/);
console.log('PASS: consensus excludes variant-only basket and pedal changes');

// Optional raw RGBA fixture for checking the real upstream texture set locally.
if (process.argv[2]) {
    const images = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    const references = ['white','red','blue','green','black'].map(n => images[n]);
    const referenceMask = context.separatePaint(references);
    const allMask = context.separatePaint([images.white, ...Object.entries(images)
        .filter(([name]) => name !== 'white').map(([, image]) => image)]);
    assert.equal(referenceMask.count, 1062);
    assert.deepEqual(Array.from(referenceMask.changed), Array.from(allMask.changed));
    for (let y=56; y<=66; y++) for (let x=96; x<=115; x++)
        assert.equal(referenceMask.changed[y*128+x], 0, 'Basket must remain unpainted');
    for (let y=10; y<=15; y++) for (let x=102; x<=115; x++)
        assert.equal(referenceMask.changed[y*128+x], 0, 'Pedals must remain unpainted');
    console.log('PASS: original texture consensus (1062 paint pixels), basket and pedals preserved');
}
