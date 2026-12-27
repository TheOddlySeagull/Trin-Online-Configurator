const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {randomUUID} = require('node:crypto');
const values = new Map();
const context = vm.createContext({console: {log() {}}, paintPalette: JSON.parse(fs.readFileSync('paint_palette.json', 'utf8')), crypto: {randomUUID}, localStorage: {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
}});
for (const file of ['data.js', 'comunicator.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8').replace(/^import .*;\r?\n/gm, '').replace(/export /g, ''), context);
}
const models = vm.runInContext('trinCarModels', context);
const ids = models.filter(m => m.minecraft).map(m => context.get_vehicle_id(m));
assert.equal(new Set(ids).size, ids.length);
for (const m of models) {
    assert.ok(Object.hasOwn(m, 'minecraft'));
    assert.equal(context.get_vehicle_model(m.variant), m);
    if (m.minecraft) {
        assert.match(context.get_vehicle_id(m), /^[a-z0-9_]+:[a-z0-9_]+$/);
        assert.equal(context.get_vehicle_model(context.get_vehicle_id(m)), m);
        assert.equal(context.get_vehicle_model({model: 'Old name', minecraft: m.minecraft}), m);
    }
}
const car = context.get_vehicle_model('Heavorum Crew Cab Dually');
assert.equal(context.get_vehicle_id(car), 'iv_tcp_v3_civil:trin_heavorum_crewcab_dually');
assert.equal(context.get_vehicle_id(context.get_vehicle_model('Bultizorg Crew Cab Dually')), 'iv_tcp_v3_civil:trin_bultizorg_substantial');
assert.equal(context.get_vehicle_id(context.get_vehicle_model('Econobox Cabriolet')), 'iv_tcp_v3_civil:trin_econobox_cabrio_c_comfort');
assert.equal(context.get_vehicle_id(context.get_vehicle_model('Foragon Pickup')), 'iv_tcp_v3_utility:trin_foragon_nrml_pickup_tq3');
assert.equal(context.get_vehicle_id(context.get_vehicle_model('Ropy 4 door')), 'iv_tcp_v3_civil:trin_ropy_4door_root');
assert.equal(context.get_vehicle_id(context.get_vehicle_model('Keipan')), 'iv_tcp_v3_civil:trin_keipan_root');
assert.equal(context.get_vehicle_model('iv_tcp_v3_civil:trin_bultizorg_root').variant, 'Bultizorg Crew Cab Dually');
assert.equal(context.get_vehicle_model('iv_tcp_v3_utility:trin_foragon_nrml_pickup_tq1').variant, 'Foragon Pickup');
assert.equal(context.get_vehicle_id(context.save_new_configuration({model:'Econobox Cabriolet', minecraft:{packID:'iv_tcp_v3_civil', systemName:'trin_econobox_cabrio_c_root'}})), 'iv_tcp_v3_civil:trin_econobox_cabrio_c_comfort');
assert.equal(context.get_vehicle_id(context.get_vehicle_model('Ropy Nova 4 door')), 'iv_tcp_v3_civil:trin_ropy_4door_comfort');
assert.equal(context.get_vehicle_id(context.get_vehicle_model('Keipan Cross')), 'iv_tcp_v3_civil:trin_keipan_comfort');
assert.equal(context.get_vehicle_id(context.get_vehicle_model('Formula F1')), 'iv_tcp_v3_txs:trin_formula');
assert.equal(context.get_vehicle_id(context.get_vehicle_model('Transortus City Bus')), 'iv_tcp_v3_utility:trin_transortus');
assert.equal(context.get_vehicle_model({model: car.variant, minecraft: {packID:'unrelated', systemName:'unknown'}}), undefined);
context.resetCurrentModel(car);
assert.equal(context.get_current_full_model(), car);
let saved = context.save_configuration('Custom Heavorum');
assert.equal(context.get_vehicle_id(saved), context.get_vehicle_id(car));
const legacy = {model: car.variant, name:'Legacy'};
values.set('saved_configurations', JSON.stringify([legacy]));
saved = context.get_saved_configurations()[0];
assert.equal(context.get_vehicle_id(saved), context.get_vehicle_id(car));
assert.equal(JSON.parse(values.get('saved_configurations'))[0].minecraft.systemName, car.minecraft.systemName);
const imported = context.save_new_configuration({model:'Renamed vehicle', minecraft:car.minecraft});
assert.equal(imported.model, car.variant);
assert.equal(context.get_vehicle_id(imported), context.get_vehicle_id(car));
const unmapped = models.find(m => !m.minecraft);
context.resetCurrentModel(unmapped);
assert.equal(context.get_current_full_model(), unmapped);
assert.equal(context.get_vehicle_id(context.save_configuration('Unmapped')), null);
console.log('PASS: catalogue IDs, legacy links, renamed vehicles, saved and imported IDs, unmapped model reset');
