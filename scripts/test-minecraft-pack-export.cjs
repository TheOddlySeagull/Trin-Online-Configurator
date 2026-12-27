const assert = require('node:assert/strict');
const fs = require('node:fs');
const {deflateSync} = require('node:zlib');
const path = require('node:path');

// Valid PNG fixtures, without relying on browser canvas or third-party modules.
function crc32(data) {
    let crc = ~0;
    for (const byte of data) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (~crc) >>> 0;
}
function chunk(type, data) {
    const length = Buffer.alloc(4), checksum = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const payload = Buffer.concat([Buffer.from(type), data]);
    checksum.writeUInt32BE(crc32(payload));
    return Buffer.concat([length, payload, checksum]);
}
function png(size, color, height = size) {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(size, 0);
    header.writeUInt32BE(height, 4);
    header[8] = 8; header[9] = 6;
    const pixels = Buffer.alloc(height * (size * 4 + 1));
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < size; x++) pixels.set(color, y * (size * 4 + 1) + 1 + x * 4);
    }
    return Buffer.concat([
        Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header),
        chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0)),
    ]);
}

// Decode local ZIP entries and verify their CRCs, then check the corresponding
// central-directory records independently from the exporter.
function readZip(bytes) {
    const result = new Map(), offsets = new Map();
    const end = bytes.length - 22;
    assert.equal(bytes.readUInt32LE(end), 0x06054b50);
    const count = bytes.readUInt16LE(end + 10);
    const centralStart = bytes.readUInt32LE(end + 16);
    assert.equal(centralStart + bytes.readUInt32LE(end + 12), end);
    let offset = 0;
    while (offset < centralStart) {
        assert.equal(bytes.readUInt32LE(offset), 0x04034b50);
        assert.equal(bytes.readUInt16LE(offset + 8), 0); // Stored.
        const length = bytes.readUInt32LE(offset + 18);
        const nameLength = bytes.readUInt16LE(offset + 26);
        const start = offset + 30 + nameLength + bytes.readUInt16LE(offset + 28);
        const name = bytes.toString('utf8', offset + 30, offset + 30 + nameLength);
        const data = bytes.subarray(start, start + length);
        assert.equal(crc32(data), bytes.readUInt32LE(offset + 14));
        assert.ok(!result.has(name));
        result.set(name, data);
        offsets.set(name, offset);
        offset = start + length;
    }
    assert.equal(offset, centralStart);
    assert.equal(result.size, count);
    for (let i = 0; i < count; i++) {
        assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
        const len = bytes.readUInt16LE(offset + 28);
        const name = bytes.toString('utf8', offset + 46, offset + 46 + len);
        const data = result.get(name);
        assert.ok(data);
        assert.equal(bytes.readUInt32LE(offset + 42), offsets.get(name));
        assert.equal(bytes.readUInt32LE(offset + 16), crc32(data));
        assert.equal(bytes.readUInt32LE(offset + 24), data.length);
        offset += 46 + len + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
    }
    assert.equal(offset, end);
    return result;
}

(async () => {
    const metadata = fs.readFileSync(path.join(__dirname, '../minecraft_vehicle_export_data.js'), 'utf8');
    const metadataURL = 'data:text/javascript;base64,' + Buffer.from(metadata).toString('base64');
    const materialURL = 'data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(__dirname, '../minecraft_material_export_data.js'))).toString('base64');
    const dyeURL = 'data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(__dirname, '../wrap_dye_palette.js'))).toString('base64');
    const {estimateWrapDyes, formatWrapDyes} = await import(dyeURL);
    const src = fs.readFileSync(path.join(__dirname, '../minecraft_pack_export.js'), 'utf8')
        .replace('./minecraft_vehicle_export_data.js', metadataURL).replace('./minecraft_material_export_data.js', materialURL).replace('./wrap_dye_palette.js', dyeURL);
    const {isExportVehicle, getSkinSubName, createGaragePackFiles, buildGaragePack, planGarageExport, getExportMetadata, getInteriorPartTones, getInteriorMaterialLists, getCraftingMaterials, collectMissingWrapRolls} =
        await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
    const dictionary = JSON.parse(fs.readFileSync(path.join(__dirname, '../utils/minecraft_id_dictionary.json'), 'utf8'));
    const legacy = '1.12.2', modern = '1.16.5';
    const createTestPackFiles = (configuration, texture, icon, customWraps = [], wrapAssets = new Map()) => {
        const {packID, files} = createGaragePackFiles([{configuration, texture, icon}], configuration.id, legacy, {customWraps, wrapAssets});
        return {packID, files, subName: getSkinSubName(configuration, customWraps)};
    };
    const buildTestPack = (configuration, texture, icon) =>
        buildGaragePack([{configuration, texture, icon}], configuration.id, legacy);
    const minecraft = {packID:'iv_tcp_v3_civil', systemName:'trin_heavorum_crewcab_dually'};
    const id = '12345678-1234-4234-8234-123456789abc';
    const configuration = {id, minecraft, name:'Custom Heavorum 紫', model:'Heavorum Crew Cab Dually', paint_layers:['Glacier White', 'Ruby'], interior:'Black', texture_url:'data:image/png;base64,abc'};
    const texture = png(512, [120,30,70,255]);
    const icon = png(128, [40,50,60,255]);
    const packID = 'trin_garage_' + id.replaceAll('-', '');
    assert.ok(isExportVehicle(configuration));
    assert.equal(getSkinSubName(configuration), '_glacierwhiteandruby_black');
    assert.equal(getSkinSubName({paint_layers:['Halloween Pumpkin'], interior:'Gray'}), '_pumpkin_gray');
    assert.equal(getSkinSubName({paint_layers:['Halloween Bloody Scales'], interior:'Black'}), '_bloodyscales_black');
    assert.equal(getSkinSubName({paint_layers:['Black Marble'], interior:'Gray & Blue'}), '_blackmarble_grayblue');
    assert.equal(getSkinSubName({paint_layers:['Deep Black', 'Ivory', 'Midnight Purple'], interior:'Brown'}), '_deepblackandivoryandmidnightpurple_brown');
    assert.equal(getSkinSubName({paint_layers:['Ruby', 'Glacier White'], interior:'Black'}), '_rubyandglacierwhite_black');
    assert.equal(getSkinSubName({paint_layers:['Ruby', 'Ruby'], interior:'Tan'}), '_rubyandruby_tan');
    assert.equal(getSkinSubName({paint_layers:['#AABBCC', 'Dark Walnut'], interior:'White'}), '_hexaabbccanddarkwalnut_white');
    const customSource = 'data:image/png;base64,abc';
    assert.equal(getSkinSubName({paint_layers:[customSource], interior:'Gray'}, [{texture:customSource, name:'My Special Wrap'}]), '_myspecialwrap_gray');
    assert.throws(() => getSkinSubName({paint_layers:[customSource], interior:'Gray'}), /no name/);
    assert.throws(() => getSkinSubName({paint_layers:[], interior:'Gray'}), /no exterior/);
    assert.throws(() => getSkinSubName({paint_layers:['Ruby']}), /Missing/);
    assert.throws(() => buildTestPack({...configuration, id:'../../unsafe'}, texture, icon), /UUID/);
    assert.throws(() => buildTestPack({...configuration, minecraft: null}, texture, icon), /not supported/);
    assert.throws(() => buildTestPack(configuration, icon, icon), /512/);
    assert.throws(() => buildTestPack(configuration, texture, Buffer.from('not PNG')), /PNG/);
    const {filename, blob} = buildTestPack(configuration, texture, icon);
    assert.equal(filename, 'My_Garage-' + packID + '-1.0.0.jar');
    const bytes = Buffer.from(await blob.arrayBuffer());
    const files = readZip(bytes);
    assert.equal(files.size, 8);
    const json = name => JSON.parse(files.get(name).toString());
    const assets = 'assets/' + packID;
    const pack = json(assets + '/packdefinition.json');
    assert.equal(pack.packID, packID);
    assert.deepEqual(pack.dependents, [minecraft.packID]);
    assert.equal(json('mcmod.info')[0].modid, packID);
    assert.equal(json('pack.mcmeta').pack.pack_format, 3);
    const skin = json(assets + '/jsondefs/skins/' + minecraft.systemName + '.json');
    assert.deepEqual(skin.skin, minecraft);
    assert.deepEqual(skin.general, minecraft);
    const definition = skin.definitions[0];
    assert.match(definition.name, /Custom Heavorum 紫/);
    assert.equal(definition.subName, "_glacierwhiteandruby_black");
    assert.equal(definition.modelName, minecraft.systemName);
    assert.equal(definition.extraMaterialLists.length, 1);
    assert.deepEqual(definition.partTones, ['_black']);
    assert.ok(definition.extraMaterialLists[0].includes('mts:iv_tpp.upholstery_pile_black:0:3'));
    assert.ok(definition.extraMaterialLists[0].includes('mts:iv_tpp.paint_bucket_glacierwhite:0:1'));
    assert.ok(definition.extraMaterialLists[0].includes('mts:iv_tpp.paint_bucket_ruby:0:1'));
    const prefix = 'assets/' + minecraft.packID + '/textures/';
    const resource = 'vehicles/' + minecraft.systemName + definition.subName + '.png';
    assert.deepEqual(files.get(prefix + resource), texture);
    assert.deepEqual(files.get(prefix + 'items/' + resource), icon);
    const loader = files.get(packID + '/ForgePackLoader.class');
    assert.equal(loader.readUInt32BE(0), 0xcafebabe);
    assert.equal(loader.readUInt16BE(6), 52); // Java 8.
    assert.ok(loader.includes(Buffer.from(packID + '/ForgePackLoader')));
    assert.ok(loader.includes(Buffer.from('Lnet/minecraftforge/fml/common/Mod;')));
    assert.ok(!loader.includes(Buffer.from('trin_garage_' + '0'.repeat(32))));
    assert.equal(createTestPackFiles(configuration, texture, icon).subName, definition.subName);
    const other = createTestPackFiles({...configuration, id:'22345678-1234-4234-8234-123456789abc'}, texture, icon);
    assert.notEqual(other.packID, packID);
    assert.equal(other.subName, definition.subName); // Same appearance, same item ID.
    assert.notEqual(createTestPackFiles({...configuration, interior:"Gray"}, texture, icon).subName, definition.subName);
    // A real garage combines skins on one vehicle and across multiple namespaces.
    const keipan = {...configuration, model:'Keipan', name:'Small car',
        minecraft:{packID:'iv_tcp_v3_civil',systemName:'trin_keipan_root'}, paint_layers:['Sky Blue'], interior:'Gray'};
    const bus = {...configuration, model:'Transortus Crystal City Bus', name:'Bus',
        minecraft:{packID:'iv_tcp_v3_utility',systemName:'trin_transortus_crystal'}, paint_layers:['Ruby'], interior:'Gray'};
    const another = {...configuration, name:'Second Heavorum', interior:'Gray'};
    const duplicate = {...configuration, name:'Latest copy'};
    const unsupported = {...configuration, name:'Unavailable', minecraft:null};
    const plan = planGarageExport([configuration, another, keipan, bus, duplicate, unsupported]);
    assert.equal(plan.entries.length, 4);
    assert.equal(plan.skipped.length, 2);
    assert.equal(plan.entries[0].configuration.name, 'Latest copy');
    assert.match(plan.skipped[1].reason, /Duplicate/);
    const entries = [
        {configuration, texture, icon},
        {configuration:another, texture, icon},
        {configuration:keipan, texture:png(512,[20,30,40,255],256), icon},
        {configuration:bus, texture:png(1024,[40,20,30,255],512), icon},
    ];
    const garage = buildGaragePack(entries, id, legacy);
    const allFiles = readZip(Buffer.from(await garage.blob.arrayBuffer()));
    assert.equal(allFiles.size, 16); // Five metadata, three skin definitions, eight PNGs.
    const garageMeta = JSON.parse(allFiles.get(assets + '/packdefinition.json'));
    assert.equal(garageMeta.packName, 'My Garage');
    assert.deepEqual(garageMeta.dependents, ['iv_tcp_v3_civil','iv_tcp_v3_utility']);
    const heavorumSkin = JSON.parse(allFiles.get(assets + '/jsondefs/skins/trin_heavorum_crewcab_dually.json'));
    assert.equal(heavorumSkin.definitions.length, 2);
    const busSkin = JSON.parse(allFiles.get(assets + '/jsondefs/skins/trin_transortus_crystal.json'));
    assert.equal(busSkin.definitions[0].modelName, 'trin_transortus');
    assert.deepEqual(busSkin.definitions[0].partTones, ['_gray','_8']);
    assert.throws(() => createGaragePackFiles([...entries, entries[0]], id, legacy), /Duplicate/);
    assert.throws(() => createGaragePackFiles([{configuration:keipan, texture, icon}], id, legacy), /512×256/);
    const interior = (systemName, color, packID = 'iv_tcp_v3_civil') => ({minecraft:{packID,systemName},interior:color});
    assert.deepEqual(getInteriorPartTones(interior('trin_heavorum_crewcab_dually','Tan')), ['_beige']);
    assert.ok(getInteriorMaterialLists(interior('trin_heavorum_crewcab_dually','Tan'))[0].includes('mts:iv_tpp.upholstery_pile_tan:0:3'));
    assert.deepEqual(getInteriorPartTones(interior('trin_footpather_phase1','Brown')), ['_brown','_lowend_nr_b','_lowend_b']);
    assert.deepEqual(getInteriorPartTones(interior('trin_footpather_phase2','Tan')), ['_beige','_midend_r1_t','_lowend_t']);
    assert.deepEqual(getInteriorPartTones(interior('trin_footpather_specialsix','White')), ['_white','_midend_r2_w','_lowend_w']);
    assert.deepEqual(getInteriorPartTones(interior('trin_footpather_specialsix','Gray & Blue')), ['_grayblue','_midend_r2_g','_lowend_g']);
    assert.deepEqual(getInteriorPartTones(interior('trin_rodeo_pickup_comfort','Red')), ['_red']);
    for (const variant of ['sedan','hatchback','cabrio']) {
        const systemName = 'trin_econobox_' + variant + '_c_comfort';
        assert.deepEqual(getInteriorPartTones(interior(systemName,'Red')), ['_red']);
        assert.deepEqual(getInteriorPartTones(interior(systemName,'Black')), ['_black']);
        const econobox = {...configuration, minecraft:{packID:'iv_tcp_v3_civil',systemName}, interior:'Black'};
        const files = new Map(createTestPackFiles(econobox,texture,icon).files);
        const skin = JSON.parse(Buffer.from(files.get(assets + '/jsondefs/skins/' + systemName + '.json')));
        assert.deepEqual(skin.definitions[0].partTones, ['_black']);
    }
    assert.deepEqual(getInteriorPartTones(interior('trin_transortus','Gray & Blue','iv_tcp_v3_utility')), ['_grayblue','_3']);
    assert.deepEqual(getInteriorPartTones(interior('trin_transortus_crystal','White','iv_tcp_v3_utility')), ['_white','_7']);
    assert.deepEqual(getInteriorPartTones(interior('trin_transortus_crystal','Brown','iv_tcp_v3_utility')), ['_brown','_8']);
    assert.deepEqual(getInteriorPartTones(interior('trin_trumon','Black','iv_tcp_v3_utility')), ['_black','_gray','_chrome']);
    assert.ok(getInteriorMaterialLists(interior('trin_bultizorg_substantial','White'))[0].includes('mts:iv_tpp.upholstery_pile_white:0:5'));
    assert.ok(getInteriorMaterialLists(interior('trin_bultizorg_substantial','Gray & Blue'))[0].includes('mts:iv_tpp.upholstery_pile_grayblue:0:3'));
    assert.ok(!getInteriorMaterialLists(interior('trin_formula','Red','iv_tcp_v3_txs'))[0].some(m => m.includes('upholstery_pile')));
    assert.throws(() => getInteriorPartTones(interior('trin_heavorum_crewcab_dually','Purple')), /Unsupported interior/);
    const catalogText = fs.readFileSync(path.join(__dirname, '../data.js'),'utf8');
    const ids = [...catalogText.matchAll(/minecraft: \{ packID: "([^"]+)", systemName: "([^"]+)" \}/g)];
    assert.equal(ids.length, 51);
    for (const [,packID,systemName] of ids) {
        const m = getExportMetadata({minecraft:{packID,systemName}});
        assert.ok(m, systemName);
        assert.equal(m.extraMaterialLists.length, 1);
        for (const color of ['Gray','White','Brown','Red','Tan','Black','Gray & Blue']) {
            const c = {minecraft:{packID,systemName},interior:color};
            const tones = getInteriorPartTones(c, m);
            assert.ok(tones.every(t => typeof t === 'string'));
            const lists = getInteriorMaterialLists(c, m);
            assert.equal(lists.length, m.extraMaterialLists.length);
            assert.deepEqual(lists.map(l => l.filter(x => !x.includes('upholstery_pile'))),
                m.extraMaterialLists.map(l => l.filter(x => !x.includes('upholstery_pile'))));
        }
    }
    // Exercise every mapped catalogue vehicle in one archive.
    const textureFixtures = new Map([
        ['512x512',texture], ['512x256',entries[2].texture], ['1024x512',entries[3].texture],
    ]);
    const wholeCatalogue = ids.map(([,packID,systemName]) => {
        const configuration = {model:systemName,minecraft:{packID,systemName},
            name:systemName,paint_layers:['Ruby'],interior:'Gray'};
        const m = getExportMetadata(configuration);
        return {configuration,texture:textureFixtures.get(m.textureDimensions.join('x')),icon};
    });
    const palette = JSON.parse(fs.readFileSync(path.join(__dirname, '../paint_palette.json')));
    for (const finish of [...palette.factoryColors, ...palette.factoryWoods, ...palette.factoryWraps]) {
        const result = getCraftingMaterials({...configuration, paint_layers:[finish.name]});
        assert.equal(result.lists[0].length, 2, finish.name);
    }
    const mixed = {...configuration, paint_layers:['Citrus','Ruby','Ruby','Dark Walnut','Black Marble','Gold Edition','Halloween Pumpkin'], has_interior_accent:true, interior_accent:'Dark Walnut'};
    const recipe = getCraftingMaterials(mixed);
    assert.deepEqual(recipe.lists[0], [
        'mts:iv_tpp.paint_bucket_citruslime:0:1', 'mts:iv_tpp.paint_bucket_ruby:0:1',
        'mts:iv_tpp.wood_panel_pile_dark_walnut:0:3', 'mts:iv_tdp_misc.crafting_stone_slab_nero_marquina:0:1',
        'mts:iv_tpp.wrap_roll_gold:0:1', 'mts:iv_tpp.wrap_roll_pumpkin:0:1', 'mts:iv_tpp.upholstery_pile_black:0:3',
    ]);
    assert.deepEqual(recipe.rolls.map(r => r.suffix), ['pumpkin']);
    const wrapConfig = {...configuration, paint_layers:['Halloween Pumpkin'], interior:'Gray'};
    const wrapConfig2 = {...configuration, paint_layers:['Halloween Pumpkin'], interior:'Tan'};
    const wrapConfig3 = {...configuration, paint_layers:['Camo Forest'], interior:'Gray'};
    const wrapEntries = [wrapConfig,wrapConfig2,wrapConfig3].map(configuration => ({configuration, texture,icon}));
    const rolls = collectMissingWrapRolls(wrapEntries.map(e => e.configuration));
    assert.deepEqual(rolls.map(r => r.suffix), ['pumpkin','camoforest']);
    const wrapAssets = new Map(rolls.map(r => [r.suffix, {texture:png(128,[80,90,100,255]), icon:png(64,[80,90,100,255]), dyes:[0,2,2]}]));
    assert.throws(() => buildGaragePack(wrapEntries,id,legacy), /Missing generated wrap-roll images/);
    const archive = readZip(Buffer.from(await buildGaragePack(wrapEntries,id,legacy,{wrapAssets}).blob.arrayBuffer()));
    const rollSkin = JSON.parse(archive.get(assets + '/jsondefs/skins/wrap_roll.json'));
    assert.deepEqual(rollSkin.skin, {packID:'iv_tpp',systemName:'wrap_roll'});
    assert.deepEqual(rollSkin.definitions.map(d=>d.subName), ['_pumpkin','_camoforest']);
    assert.deepEqual(rollSkin.definitions[0].extraMaterialLists, [['minecraft:pumpkin:0:1','minecraft:dye:0:1','minecraft:vine:0:1']]);
    assert.deepEqual(rollSkin.definitions[1].extraMaterialLists, [['minecraft:dye:0:1','minecraft:dye:2:2']]);
    const black = [29,29,33,255], white = [249,255,254,255], red = [176,46,38,255];
    const green = [94,124,22,255], blue = [60,68,170,255];
    assert.deepEqual(estimateWrapDyes([...red,...red,...blue]), [1,1,4]);
    assert.deepEqual(estimateWrapDyes([...red,...green,...blue]), [1,2,4]);
    assert.deepEqual(estimateWrapDyes([...black,...white,...white]), [0,15,15]);
    assert.deepEqual(estimateWrapDyes([...red,...blue.slice(0,3),0]), [1,1,1]);
    assert.deepEqual(estimateWrapDyes([0,0,0,0]), [15,15,15]);
    assert.deepEqual(estimateWrapDyes([...red,...red]), [1,1,1]);
    assert.deepEqual(formatWrapDyes([1,1,4]), ['minecraft:dye:1:2','minecraft:dye:4:1']);
    assert.throws(() => formatWrapDyes([1,2]), /exactly three/);
    assert.throws(() => formatWrapDyes([1,2,16]), /valid Minecraft dye/);
    assert.ok(archive.has('assets/iv_tpp/textures/decors/wrap_roll_pumpkin.png'));
    assert.ok(archive.has('assets/iv_tpp/textures/items/decors/wrap_roll_camoforest.png'));
    assert.deepEqual(getCraftingMaterials({...configuration,paint_layers:['#F2FAFF']}).lists[0][0], 'mts:iv_tpp.paint_bucket_glacierwhite:0:1');
    assert.equal(getCraftingMaterials({...configuration,paint_layers:[customSource]}, [{texture:customSource,name:'My Special Wrap'}]).rolls[0].suffix,'custommyspecialwrap');
    assert.equal(getCraftingMaterials({...configuration,paint_layers:['Carbon Fiber']}).rolls.length,0);
    const fullGarage = buildGaragePack(wholeCatalogue,id,legacy);
    const fullArchive = readZip(Buffer.from(await fullGarage.blob.arrayBuffer()));
    assert.equal(fullArchive.size, 5 + 51 * 3);
    // Export both versions from the same garage. Only the loader, metadata
    // and ingredient IDs differ; all skin/item IDs and PNGs stay byte-identical.
    assert.throws(() => buildGaragePack(wrapEntries, id, modern, {wrapAssets}), /dictionary/);
    assert.throws(() => buildGaragePack(wrapEntries, id, '1.20.1', {wrapAssets, dictionary}), /Unsupported Minecraft version/);
    const modernPack = buildGaragePack(wrapEntries, id, modern, {wrapAssets, dictionary});
    assert.equal(modernPack.filename, 'My_Garage-' + packID + '-1.0.0-1.16.5.jar');
    const modernBytes = Buffer.from(await modernPack.blob.arrayBuffer());
    const modernArchive = readZip(modernBytes);
    assert.equal(modernArchive.size, archive.size);
    assert.ok(!modernArchive.has('mcmod.info'));
    assert.equal(JSON.parse(modernArchive.get('pack.mcmeta')).pack.pack_format, 6);
    const toml = modernArchive.get('META-INF/mods.toml').toString();
    assert.match(toml, /modLoader="javafml"/);
    assert.match(toml, /loaderVersion="\[36,\)"/);
    assert.ok(toml.includes('modId="' + packID + '"'));
    assert.ok(toml.includes('modId="minecraft"\nmandatory=true\nversionRange="[1.16.5]"'));
    assert.ok(toml.includes('modId="mts"\nmandatory=true\nversionRange="[24.0.0,)"'));
    assert.ok(toml.includes('modId="iv_tpp"'));
    assert.ok(toml.includes('modId="iv_tcp_v3_civil"'));
    assert.ok(!toml.includes('modId="iv_tdp_misc"'));
    const stone = {...configuration, paint_layers:['Black Marble']};
    const stoneArchive = new Map(createGaragePackFiles([{configuration:stone,texture,icon}],id,modern,{dictionary}).files);
    assert.ok(Buffer.from(stoneArchive.get('META-INF/mods.toml')).toString().includes('modId="iv_tdp_misc"'));
    const modernSkin = JSON.parse(modernArchive.get(assets + '/jsondefs/skins/wrap_roll.json'));
    assert.deepEqual(modernSkin.definitions[0].extraMaterialLists, [['minecraft:pumpkin:0:1','minecraft:black_dye:0:1','minecraft:vine:0:1']]);
    assert.deepEqual(modernSkin.definitions[1].extraMaterialLists, [['minecraft:black_dye:0:1','minecraft:green_dye:0:2']]);
    for (const [file, bytes] of archive) {
        if (file.endsWith('.png')) assert.deepEqual(modernArchive.get(file), bytes);
        if (file.startsWith('assets/') && file.endsWith('.json') && !file.endsWith('/wrap_roll.json')) {
            assert.deepEqual(modernArchive.get(file), bytes);
        }
    }
    for (let dye = 0; dye < 16; dye++) {
        const fixture = new Map(wrapAssets);
        fixture.set('camoforest', {...fixture.get('camoforest'), dyes:[dye,dye,dye]});
        const files = new Map(createGaragePackFiles(wrapEntries,id,modern,{wrapAssets:fixture,dictionary}).files);
        const roll = JSON.parse(Buffer.from(files.get(assets + '/jsondefs/skins/wrap_roll.json')));
        assert.deepEqual(roll.definitions[1].extraMaterialLists, [[dictionary.replacements['minecraft:dye:' + dye + ':'] + '3']]);
    }
    const incompleteDictionary = {...dictionary, replacements:{...dictionary.replacements}};
    delete incompleteDictionary.replacements['minecraft:dye:0:'];
    assert.throws(() => buildGaragePack(wrapEntries,id,modern,{wrapAssets,dictionary:incompleteDictionary}), /Missing modern dye mapping/);
    const modernLoader = modernArchive.get(packID + '/ForgePackLoader.class');
    assert.equal(modernLoader.readUInt32BE(0), 0xcafebabe);
    assert.equal(modernLoader.readUInt16BE(6), 52);
    assert.ok(modernLoader.includes(Buffer.from(packID + '/ForgePackLoader')));
    assert.ok(modernLoader.includes(Buffer.from('Lnet/minecraftforge/fml/common/Mod;')));
    assert.ok(modernLoader.includes(Buffer.from('value')));
    assert.ok(!modernLoader.includes(Buffer.from('modid')));
    assert.ok(!modernLoader.includes(Buffer.from('trin_garage_' + '0'.repeat(32))));
    // Independently decode the constant pool and class-level annotation.
    let cursor = 10;
    const pool = [null];
    for (let i = 1; i < modernLoader.readUInt16BE(8); i++) {
        const tag = modernLoader[cursor++];
        if (tag === 1) {
            const size = modernLoader.readUInt16BE(cursor); cursor += 2;
            pool.push(modernLoader.toString('utf8', cursor, cursor + size)); cursor += size;
        } else {
            assert.ok([7,10,12].includes(tag));
            cursor += tag === 7 ? 2 : 4;
            pool.push(null);
        }
    }
    cursor += 6;
    assert.equal(modernLoader.readUInt16BE(cursor), 0); cursor += 2; // Interfaces
    assert.equal(modernLoader.readUInt16BE(cursor), 0); cursor += 2; // Fields
    assert.equal(modernLoader.readUInt16BE(cursor), 1); cursor += 2; // Constructor
    cursor += 6;
    const methodAttributes = modernLoader.readUInt16BE(cursor); cursor += 2;
    for (let i = 0; i < methodAttributes; i++) {
        const len = modernLoader.readUInt32BE(cursor + 2); cursor += 6 + len;
    }
    assert.equal(modernLoader.readUInt16BE(cursor), 1); cursor += 2;
    assert.equal(pool[modernLoader.readUInt16BE(cursor)], 'RuntimeVisibleAnnotations'); cursor += 6;
    assert.equal(modernLoader.readUInt16BE(cursor), 1); cursor += 2;
    assert.equal(pool[modernLoader.readUInt16BE(cursor)], 'Lnet/minecraftforge/fml/common/Mod;'); cursor += 2;
    assert.equal(modernLoader.readUInt16BE(cursor), 1); cursor += 2;
    assert.equal(pool[modernLoader.readUInt16BE(cursor)], 'value'); cursor += 2;
    assert.equal(modernLoader.toString('ascii', cursor, cursor + 1), 's'); cursor++;
    assert.equal(pool[modernLoader.readUInt16BE(cursor)], packID); cursor += 2;
    assert.equal(cursor, modernLoader.length);
    const modernFull = readZip(Buffer.from(await buildGaragePack(wholeCatalogue,id,modern,{dictionary}).blob.arrayBuffer()));
    assert.equal(modernFull.size, fullArchive.size);
    for (const pack of ['iv_tcp_v3_civil','iv_tcp_v3_utility','iv_tcp_v3_txs']) assert.ok(modernFull.get('META-INF/mods.toml').toString().includes('modId="' + pack + '"'));
    for (const [file, bytes] of fullArchive) if (file.startsWith('assets/')) assert.deepEqual(modernFull.get(file), bytes);
    if (process.argv[4]) fs.writeFileSync(process.argv[4], modernBytes);
    if (process.argv[3]) fs.writeFileSync(process.argv[3], Buffer.from(await fullGarage.blob.arrayBuffer()));
    // Optionally leave a unit-test JAR for JVM/ZIP-tool verification.
    if (process.argv[2]) fs.writeFileSync(process.argv[2], bytes);
    console.log('PASS: both Minecraft versions, Forge metadata and Java 8 loaders, ZIP CRCs, identical PNGs/IDs, version-specific wrap dyes, 51-vehicle export, interior tones and materials, duplicates and unsupported versions');
})().catch(error => { console.error(error); process.exitCode = 1; });
