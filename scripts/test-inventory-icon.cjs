const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
    const source = fs.readFileSync(path.join(__dirname, '../inventory_icon.js'), 'utf8');
    const {composeInventoryIcon} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    const size = 128;
    const vehicle = new Uint8ClampedArray(size * size * 4);
    const overlay = new Uint8ClampedArray(vehicle.length);
    const pixel = (x, y) => (y * size + x) * 4;
    for (let y = 0; y < 28; y++) {
        for (let x = 0; x < size; x++) overlay.set([40, 100, 150, y < 24 ? 255 : 130], pixel(x, y));
    }
    // A tall model overlapping the logo in the raw render, with translucent edges.
    for (let y = 1; y < 127; y++) {
        for (let x = 5; x < 123; x++) {
            vehicle.set([200, 150, 100, x === 5 || x === 122 ? 127 : 180], pixel(x, y));
        }
    }
    const result = composeInventoryIcon(vehicle, overlay);
    assert.deepEqual(result.subarray(0, 28 * size * 4), overlay.subarray(0, 28 * size * 4));
    let bodyCount = 0;
    for (let y = 28; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const alpha = result[pixel(x, y) + 3];
            assert.ok(alpha === 0 || alpha === 255);
            if (alpha === 255) {
                bodyCount++;
                assert.ok(y >= 30 && y < 126);
                assert.ok(x >= 2 && x < 126);
            }
        }
    }
    assert.ok(bodyCount > 0);
    // Small normal icons remain at native size, low alpha pixels disappear.
    vehicle.fill(0);
    vehicle.set([10, 20, 30, 128], pixel(50, 60));
    vehicle.set([40, 50, 60, 127], pixel(51, 60));
    const small = composeInventoryIcon(vehicle, overlay);
    assert.deepEqual(Array.from(small.subarray(pixel(63, 63), pixel(63, 63) + 4)), [10, 20, 30, 255]);
    assert.throws(() => composeInventoryIcon(new Uint8ClampedArray(vehicle.length), overlay), /empty/);
    assert.throws(() => composeInventoryIcon(vehicle, new Uint8ClampedArray(4)), /dimensions/);
    console.log('PASS: logo opacity retained, vehicle alpha threshold, native pixel sizing, logo clearance and bounds');
})().catch(err => { console.error(err); process.exitCode = 1; });
