// Run with: node scripts/test-vehicle-framing.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('configurator_renderer.js', 'utf8');
const context = vm.createContext({});
vm.runInContext(source.replace(/^import .*;\s*$/gm, '').replace(/\bexport /g, ''), context);
const fit = context.getFitDistance;
for (const radius of [0.5, 2, 8, 24]) {
    for (const aspect of [0.4, 0.75, 1, 1.5, 2.5]) {
        const halfFov = 50 * Math.PI / 360;
        const limitingAngle = Math.min(halfFov, Math.atan(Math.tan(halfFov) * aspect));
        const distance = fit(radius, 50, aspect);
        assert.ok(Math.asin(radius / distance) < limitingAngle, 'Sphere must fit both axes');
        assert.ok(Math.abs(distance * Math.sin(limitingAngle) / radius - 1.12) < 1e-10);
    }
}
assert.ok(fit(8, 50, 0.5) > fit(8, 50, 2));
assert.ok(fit(24, 50, 1) > fit(2, 50, 1));
assert.ok(Number.isFinite(fit(0, 50, 1)));
console.log('PASS: vehicle framing across 20 size/aspect combinations');
