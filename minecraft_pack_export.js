// Browser-side Minecraft Forge 1.12.2 and 1.16.5 / Immersive Vehicles skin pack exporter.
import { formatWrapDyes } from './wrap_dye_palette.js';
import { vehicleExportMetadata } from './minecraft_vehicle_export_data.js';
import { paintBuckets, woodPanels, stoneSlabs, registeredWrapRolls, factoryWrapNames } from './minecraft_material_export_data.js';

export const ICON_SIZE = 128;

export function getExportMetadata(model) {
    const target = model?.minecraft;
    if (!target) return null;
    return vehicleExportMetadata[target.packID + ':' + target.systemName] || null;
}

export function isExportVehicle(model) {
    return Boolean(getExportMetadata(model));
}

const encoder = new TextEncoder();
const templateID = 'trin_garage_' + '0'.repeat(32);
// Java 8 class compiled from scripts/forge1122/ForgePackLoader.java.
// It contains only an empty constructor and the Forge @Mod annotation.
const loaderTemplate1122 = 'yv66vgAAADQAFgoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBwAIAQA8dHJpbl9nYXJhZ2VfMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAvRm9yZ2VQYWNrTG9hZGVyAQAEQ29kZQEAGVJ1bnRpbWVWaXNpYmxlQW5ub3RhdGlvbnMBACNMbmV0L21pbmVjcmFmdGZvcmdlL2ZtbC9jb21tb24vTW9kOwEABW1vZGlkAQAsdHJpbl9nYXJhZ2VfMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDABAARuYW1lAQAXVHJpbiBHYXJhZ2UgVGVzdCBFeHBvcnQBAAd2ZXJzaW9uAQAFMS4wLjABAAxkZXBlbmRlbmNpZXMBAExyZXF1aXJlZC1hZnRlcjptdHNAWzI0LjAuMCwpO3JlcXVpcmVkLWFmdGVyOml2X3RjcF92MztyZXF1aXJlZC1hZnRlcjppdl90cHA7AQAZYWNjZXB0ZWRNaW5lY3JhZnRWZXJzaW9ucwEACFsxLjEyLjJdACEABwACAAAAAAABAAEABQAGAAEACQAAABEAAQABAAAABSq3AAGxAAAAAAABAAoAAAAfAAEACwAFAAxzAA0ADnMADwAQcwARABJzABMAFHMAFQ==';

// Java 8 classfile equivalent to scripts/forge1165/ForgePackLoader.java.
// Forge 1.16 uses @Mod(value = packID); mods.toml declares the metadata.
const loaderTemplate1165 = 'yv66vgAAADQADgoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBwAIAQA8dHJpbl9nYXJhZ2VfMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAvRm9yZ2VQYWNrTG9hZGVyAQAEQ29kZQEAGVJ1bnRpbWVWaXNpYmxlQW5ub3RhdGlvbnMBACNMbmV0L21pbmVjcmFmdGZvcmdlL2ZtbC9jb21tb24vTW9kOwEABXZhbHVlAQAsdHJpbl9nYXJhZ2VfMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAAIQAHAAIAAAAAAAEAAQAFAAYAAQAJAAAAEQABAAEAAAAFKrcAAbEAAAAAAAEACgAAAAsAAQALAAEADHMADQ==';

export const minecraftVersions = Object.freeze(['1.12.2', '1.16.5']);

function validateMinecraftVersion(version) {
    if (!minecraftVersions.includes(version)) throw new Error('Unsupported Minecraft version: ' + version);
}

// The dictionary is loaded from the pinned Trin-Pack-Utils submodule.
// Only ingredient strings are converted; quantities, skin IDs and assets stay identical.
function convertMaterialLists(lists, dictionary) {
    const replacements = dictionary.replacements;
    return lists.map(list => list.map(material => {
        for (const [source, target] of Object.entries(replacements)) {
            if (material.startsWith(source)) return target + material.slice(source.length);
        }
        if (material.startsWith('minecraft:dye:')) throw new Error('Missing modern dye mapping: ' + material);
        return material;
    }));
}

function validateDictionary(dictionary) {
    if (!dictionary || !dictionary.replacements || !Object.keys(dictionary.replacements).length ||
        !Object.entries(dictionary.replacements).every(([source, target]) =>
            source.endsWith(':') && typeof target === 'string' && target.endsWith(':'))) {
        throw new Error('Invalid or missing Trin-Pack-Utils Minecraft ID dictionary.');
    }
}

function forge1165Metadata(packID, entries, groups) {
    // The namespaces are declared as Forge mod IDs by Civil Pack V3/V4.
    const dependencies = new Map([
        ['forge', '[36,)'], ['minecraft', '[1.16.5]'], ['mts', '[24.0.0,)'],
        ['iv_tpp', '[2.29.0,)'],
    ]);
    for (const group of groups.values()) if (!dependencies.has(group.skin.packID)) dependencies.set(group.skin.packID, '[0,)');
    if ([...groups.values()].some(group => group.definitions.some(definition =>
        definition.extraMaterialLists.some(list => list.some(item => item.startsWith('mts:iv_tdp_misc.')))))) {
        dependencies.set('iv_tdp_misc', '[0,)');
    }
    const header = [
        'modLoader="javafml"', 'loaderVersion="[36,)"', 'license="All rights reserved"', '',
        '[[mods]]', 'modId="' + packID + '"', 'version="1.0.0"', 'displayName="My Garage"',
        'description="Trin Garage: ' + entries.length + ' customized vehicle skin(s)"', '',
    ];
    return encoder.encode([...header, ...[...dependencies].flatMap(([modId, range]) => [
        '[[dependencies.' + packID + ']]', 'modId="' + modId + '"', 'mandatory=true',
        'versionRange="' + range + '"', 'ordering="' + (modId === 'forge' || modId === 'minecraft' ? 'NONE' : 'AFTER') + '"',
        'side="BOTH"', '',
    ])].join('\n'));
}


function packUUID(id) {
    if (typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
        throw new Error('Save this configuration again before exporting: a valid UUID is required.');
    }
    return id.replace(/-/g, '').toLowerCase();
}

// Legacy display names whose existing Trin item IDs use shorter names.
const finishAliases = {
    'halloween pumpkin': 'pumpkin',
    'halloween bloody scales': 'bloodyscales',
};

function normalizeSkinName(value) {
    if (typeof value !== 'string') throw new Error('Missing finish or interior name.');
    const normalized = value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!normalized) throw new Error('Finish and interior names must contain letters or numbers.');
    return normalized;
}

function finishName(finish, customWraps) {
    if (typeof finish !== 'string') throw new Error('Missing exterior finish.');
    if (/^#[0-9a-f]{6}$/i.test(finish)) return 'hex' + finish.slice(1).toLowerCase();
    if (/^(data:image\/|https?:\/\/)/i.test(finish)) {
        const wrap = customWraps.find(entry => entry.texture === finish);
        if (!wrap?.name?.trim()) {
            throw new Error('The saved custom wrap has no name. Add it to your wrap library before exporting.');
        }
        return normalizeSkinName(wrap.name);
    }
    const key = finish.trim().toLowerCase();
    return Object.hasOwn(finishAliases, key) ? finishAliases[key] : normalizeSkinName(finish);
}

// The skin/item identifier follows the factory convention, independent of the
// configuration UUID. Paint layers remain ordered, including repeated finishes.
export function getSkinSubName(configuration, customWraps = []) {
    if (!Array.isArray(configuration.paint_layers) || !configuration.paint_layers.length) {
        throw new Error('The saved configuration has no exterior finish.');
    }
    const body = configuration.paint_layers.map(finish => finishName(finish, customWraps)).join('and');
    const interior = normalizeSkinName(configuration.interior);
    return '_' + body + '_' + interior;
}

// IDs verified against the current Trin Part Pack main branch. Use _tan for
// seats/vents once the backward-compatible Tan alias is released.
const TAN_SEAT_TONE = '_beige';
const interiorFinishes = {
    gray:     { seat: '_gray',     dashboard: 'g', bus: '_8' },
    white:    { seat: '_white',    dashboard: 'w', bus: '_7' },
    brown:    { seat: '_brown',    dashboard: 'b' },
    red:      { seat: '_red',      dashboard: 'r', bus: '_2' },
    tan:      { seat: TAN_SEAT_TONE, dashboard: 't' },
    black:    { seat: '_black',    dashboard: 'g' },
    grayblue: { seat: '_grayblue', dashboard: 'g', bus: '_3' },
};

// Only registered dashboard variants, not just textures present on disk.
// _b is brown. There are no Black/Gray & Blue dashboards. The Parts Pack
// tone audit registers the existing R2 White texture.
const dashboardTones = {
    dashboard_lowend_nr: {prefix: '_lowend_nr_', suffixes: 'gwrtb'},
    dashboard_midend_r1: {prefix: '_midend_r1_', suffixes: 'gwrtb'},
    dashboard_midend_r2: {prefix: '_midend_r2_', suffixes: 'gwrtb'},
    dashboard_bottom_lowend: {prefix: '_lowend_', suffixes: 'gwrtb'},
};

function getInteriorFinish(name) {
    const key = normalizeSkinName(name);
    if (!Object.hasOwn(interiorFinishes, key)) throw new Error('Unsupported interior color: ' + name);
    return {key, ...interiorFinishes[key]};
}

// toneIndex is one-based. Change only the slots actually used for upholstery
// or interior parts; retain unrelated defaults (e.g. the Trumon light tones).
export function getInteriorPartTones(configuration, metadata = getExportMetadata(configuration)) {
    if (!metadata) throw new Error('Vehicle not supported for Minecraft export.');
    const finish = getInteriorFinish(configuration.interior);
    const tones = [...metadata.partTones];
    for (const [index, kind] of Object.entries(metadata.interiorToneSlots || {})) {
        const offset = Number(index) - 1;
        if (kind === 'seat') {
            tones[offset] = finish.seat;
        } else if (kind === 'bus_seat') {
            // Numbered passenger-seat patterns are not all available in the
            // upholstery palette. Keep the factory pattern when no match exists.
            tones[offset] = finish.bus || tones[offset] || '_8';
        } else if (Object.hasOwn(dashboardTones, kind)) {
            const {prefix, suffixes} = dashboardTones[kind];
            const suffix = suffixes.includes(finish.dashboard) ? finish.dashboard : 'g';
            tones[offset] = prefix + suffix;
        }
    }
    return tones;
}

// Replace only the interior crafting material. The exterior recipe stays
// unchanged until the exterior material mapping is implemented.
export function getInteriorMaterialLists(configuration, metadata = getExportMetadata(configuration)) {
    if (!metadata) throw new Error('Vehicle not supported for Minecraft export.');
    const {key} = getInteriorFinish(configuration.interior);
    return metadata.extraMaterialLists.map(list => list.map(material => {
        const match = /^mts:iv_tpp\.upholstery_pile_[a-z0-9_]+:0:(\d+)$/.exec(material);
        if (!match) return material;
        const amount = metadata.upholsteryAmounts?.[key] ?? Number(match[1]);
        return 'mts:iv_tpp.upholstery_pile_' + key + ':0:' + amount;
    }));
}

// Paint and solid materials are regular registered items. Missing wraps are
// skins of the original TPP roll, never independent decor definitions.
const tppMaterial = (item, amount = 1) => 'mts:iv_tpp.' + item + ':0:' + amount;
const wrapIngredients = {
    pumpkin: ['minecraft:pumpkin:0:1', 'minecraft:dye:0:1', 'minecraft:vine:0:1'],
    bloodyscales: ['minecraft:redstone:0:1', 'minecraft:leather:0:1'],
    spongebob: ['minecraft:sponge:0:6'],
};

function nearestPaint(hex) {
    const rgb = value => [1,3,5].map(i => parseInt(value.slice(i,i+2),16));
    const target = rgb(hex);
    const distance = value => rgb(value.hex).reduce((sum, channel, i) => sum + (channel-target[i])**2, 0);
    return Object.values(paintBuckets).reduce((best, value) => distance(value) < distance(best) ? value : best).id;
}

function resolveMaterial(finish, customWraps) {
    if (Object.hasOwn(paintBuckets, finish)) return {item: tppMaterial('paint_bucket_' + paintBuckets[finish].id)};
    if (/^#[0-9a-f]{6}$/i.test(finish)) return {item: tppMaterial('paint_bucket_' + nearestPaint(finish))};
    if (Object.hasOwn(woodPanels, finish)) return {item: tppMaterial('wood_panel_pile_' + woodPanels[finish]), type: 'wood'};
    if (Object.hasOwn(stoneSlabs, finish)) return {item: 'mts:iv_tdp_misc.crafting_stone_slab_' + stoneSlabs[finish] + ':0:1'};
    if (finish === 'Carbon Fiber') return {item: tppMaterial('carbon_fiber_pile')};
    if (Object.hasOwn(registeredWrapRolls, finish)) return {item: tppMaterial('wrap_roll_' + registeredWrapRolls[finish])};
    const custom = /^(data:image\/|https?:\/\/)/i.test(finish);
    if (!custom && !factoryWrapNames.includes(finish)) throw new Error('Unsupported finish for crafting: ' + finish);
    const suffix = (custom ? 'custom' : '') + finishName(finish, customWraps);
    const name = custom ? customWraps.find(wrap => wrap.texture === finish).name : finish;
    return {
        item: tppMaterial('wrap_roll_' + suffix),
        roll: {suffix, name, finish, extraMaterialLists: wrapIngredients[suffix] ? [wrapIngredients[suffix]] : null},
    };
}

export function getCraftingMaterials(configuration, customWraps = [], metadata = getExportMetadata(configuration)) {
    if (!metadata) throw new Error('Vehicle not supported for Minecraft export.');
    const materials = new Map(), rolls = new Map();
    function add(finish, accent = false) {
        const {item, roll, type} = resolveMaterial(finish, customWraps);
        const key = item.slice(0, item.lastIndexOf(':'));
        const quantity = type === 'wood' && !accent && configuration.minecraft.systemName.startsWith('trin_heavorum') ? 2 : 1;
        // A shared exterior finish only needs one set of materials; an interior
        // accent is a separate application and adds one additional panel/roll.
        materials.set(key, accent ? (materials.get(key) || 0) + quantity : Math.max(materials.get(key) || 0, quantity));
        if (roll) {
            if (rolls.has(roll.suffix) && rolls.get(roll.suffix).finish !== roll.finish) throw new Error('Conflicting wrap names: ' + roll.name);
            rolls.set(roll.suffix, roll);
        }
    }
    for (const finish of configuration.paint_layers || []) add(finish);
    if (configuration.has_interior_accent && configuration.interior_accent) add(configuration.interior_accent, true);
    const exterior = [...materials].map(([key, amount]) => key + ':' + amount);
    // Replace the reference vehicle's paint, not its upholstery quantity.
    const lists = getInteriorMaterialLists(configuration, metadata).map(list => [
        ...exterior, ...list.filter(item => item.includes('.upholstery_pile_')),
    ]);
    return {lists, rolls: [...rolls.values()]};
}

export function collectMissingWrapRolls(configurations, customWraps = []) {
    const rolls = new Map();
    for (const configuration of configurations) {
        for (const roll of getCraftingMaterials(configuration, customWraps).rolls) {
            if (rolls.has(roll.suffix) && rolls.get(roll.suffix).finish !== roll.finish) throw new Error('Conflicting wrap names: ' + roll.name);
            rolls.set(roll.suffix, roll);
        }
    }
    return [...rolls.values()];
}

export function createForgeLoader(packID, version) {
    validateMinecraftVersion(version);
    if (!/^trin_garage_[a-f0-9]{32}$/.test(packID)) throw new Error('Invalid pack ID.');
    const bytes = Uint8Array.from(atob(version === "1.12.2" ? loaderTemplate1122 : loaderTemplate1165), char => char.charCodeAt(0));
    const find = encoder.encode(templateID);
    const replace = encoder.encode(packID);
    let count = 0;
    for (let i = 0; i <= bytes.length - find.length; i++) {
        if (find.every((byte, index) => byte === bytes[i + index])) {
            bytes.set(replace, i);
            i += find.length - 1;
            count++;
        }
    }
    if (count !== 2) throw new Error('Invalid Forge loader template.');
    return bytes;
}

function validatePNG(bytes, dimensions, label) {
    const [width, height] = dimensions;
    const signature = [137, 80, 78, 71, 13, 10, 26, 10];
    if (!(bytes instanceof Uint8Array) || bytes.length < 33 ||
        !signature.every((byte, index) => bytes[index] === byte) ||
        String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR') {
        throw new Error(label + ' must be a PNG image.');
    }
    const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (header.getUint32(16) !== width || header.getUint32(20) !== height) {
        throw new Error(label + ' must be ' + width + '×' + height + ' pixels.');
    }
}

function json(value) {
    return encoder.encode(JSON.stringify(value, null, 2) + '\n');
}

export function validateExportTexture(configuration, texture) {
    const metadata = getExportMetadata(configuration);
    if (!metadata) throw new Error('Vehicle not supported for Minecraft export.');
    validatePNG(texture, metadata.textureDimensions, 'Vehicle texture');
}

// Newest garage entries take precedence when two configurations have the same
// Minecraft item ID. Distinct vehicles, packs and skin suffixes are independent.
export function planGarageExport(configurations, customWraps = []) {
    const entries = [], skipped = [], seen = new Set();
    for (const configuration of [...configurations].reverse()) {
        const name = configuration.name || configuration.model || 'Unnamed vehicle';
        try {
            if (!isExportVehicle(configuration)) throw new Error('No supported Minecraft vehicle ID.');
            if (!configuration.texture_url) throw new Error('No saved texture.');
            const subName = getSkinSubName(configuration, customWraps);
            getInteriorFinish(configuration.interior);
            getCraftingMaterials(configuration, customWraps);
            const {packID, systemName} = configuration.minecraft;
            const itemID = packID + ':' + systemName + subName;
            if (seen.has(itemID)) throw new Error('Duplicate Minecraft item ID: ' + itemID);
            seen.add(itemID);
            entries.push({configuration, subName, itemID});
        } catch (error) {
            skipped.push({name, reason: error.message});
        }
    }
    return {entries, skipped};
}

// Paths mirror the Gramados Expansion Pack: skin JSON belongs to the new
// pack, but the texture and icon use the original vehicle's resource namespace.
export function createGaragePackFiles(entries, id, version, {customWraps = [], wrapAssets = new Map(), dictionary} = {}) {
    validateMinecraftVersion(version);
    if (version === '1.16.5') validateDictionary(dictionary);
    const packName = 'My Garage';
    if (!entries.length) throw new Error('No vehicles to export.');
    const packID = 'trin_garage_' + packUUID(id);
    const packAssets = 'assets/' + packID;
    const groups = new Map(), resources = new Map(), dependencies = new Set();
    for (const {configuration, texture, icon} of entries) {
        const metadata = getExportMetadata(configuration);
        if (!metadata) throw new Error('Vehicle not supported for Minecraft export.');
        validateExportTexture(configuration, texture);
        validatePNG(icon, [ICON_SIZE, ICON_SIZE], 'Inventory icon');
        const subName = getSkinSubName(configuration, customWraps);
        const {packID: targetPackID, systemName} = configuration.minecraft;
        const target = {packID: targetPackID, systemName};
        const key = targetPackID + ':' + systemName;
        const resourceName = systemName + subName;
        const targetAssets = 'assets/' + targetPackID;
        const texturePath = targetAssets + '/textures/vehicles/' + resourceName + '.png';
        const iconPath = targetAssets + '/textures/items/vehicles/' + resourceName + '.png';
        if (resources.has(texturePath)) throw new Error('Duplicate Minecraft item: ' + key + subName);
        dependencies.add(targetPackID);

        if (!groups.has(key)) groups.set(key, {general: {...target}, skin: {...target}, definitions: []});
        const label = String(configuration.model || systemName).trim();
        const vehicleName = label.startsWith('Trin ') ? label : 'Trin ' + label;
        const name = String(configuration.name || label).trim().slice(0, 100) || label;
        const definition = {
            subName,
            modelName: metadata.modelName,
            name: vehicleName + ' - ' + name,
            description: 'Trin Garage skin. Customized exterior and interior; factory mechanical parts.',
            extraMaterialLists: getCraftingMaterials(configuration, customWraps, metadata).lists,
        };
        const partTones = getInteriorPartTones(configuration, metadata);
        if (partTones.length) definition.partTones = partTones;
        groups.get(key).definitions.push(definition);
        resources.set(texturePath, texture);
        resources.set(iconPath, icon);
    }

    const rolls = collectMissingWrapRolls(entries.map(entry => entry.configuration), customWraps);
    if (rolls.length) {
        const target = {packID: 'iv_tpp', systemName: 'wrap_roll'};
        const definitions = [];
        for (const roll of rolls) {
            const asset = wrapAssets.get(roll.suffix);
            if (!asset) throw new Error('Missing generated wrap-roll images: ' + roll.name);
            validatePNG(asset.texture, [128,128], 'Wrap roll texture');
            validatePNG(asset.icon, [64,64], 'Wrap roll icon');
            const subName = '_' + roll.suffix;
            definitions.push({subName, modelName: 'wrap_roll', name: 'Car Wrap Roll - ' + roll.name, extraMaterialLists: roll.extraMaterialLists || [formatWrapDyes(asset.dyes)]});
            resources.set('assets/iv_tpp/textures/decors/wrap_roll' + subName + '.png', asset.texture);
            resources.set('assets/iv_tpp/textures/items/decors/wrap_roll' + subName + '.png', asset.icon);
        }
        groups.set('iv_tpp:wrap_roll', {general: {...target}, skin: {...target}, definitions});
        dependencies.add('iv_tpp');
    }

    // 1.16.5 uses flattened vanilla ingredient IDs but the same IV skins and PNG paths.
    if (version === '1.16.5') {
        for (const group of groups.values()) {
            for (const definition of group.definitions) {
                definition.extraMaterialLists = convertMaterialLists(definition.extraMaterialLists, dictionary);
            }
        }
    }

    const files = [
        ['META-INF/MANIFEST.MF', encoder.encode('Manifest-Version: 1.0\r\n\r\n')],
        [packID + '/ForgePackLoader.class', createForgeLoader(packID, version)],
        ['pack.mcmeta', json({ pack: { description: 'Trin Garage Resources', pack_format: version === '1.12.2' ? 3 : 6 } })],
        version === '1.12.2'
            ? ['mcmod.info', json([{modid: packID, name: packName, version: '1.0.0', mcversion: version,
                description: 'Trin Garage: ' + entries.length + ' customized vehicle skin(s)'}])]
            : ['META-INF/mods.toml', forge1165Metadata(packID, entries, groups)],
        [packAssets + '/packdefinition.json', json({ packID, packName, fileStructure: 0, dependents: [...dependencies] })],
    ];

    // Keep the original single-vehicle path; qualify by namespace only if two
    // packs happen to use the same system name.
    const counts = new Map();
    for (const group of groups.values()) counts.set(group.skin.systemName, (counts.get(group.skin.systemName) || 0) + 1);
    for (const group of groups.values()) {
        const {packID: targetPackID, systemName} = group.skin;
        const filename = counts.get(systemName) > 1 ? targetPackID + '/' + systemName : systemName;
        files.push([packAssets + '/jsondefs/skins/' + filename + '.json', json(group)]);
    }
    files.push(...resources);
    return {packID, files};
}

const crcTable = Uint32Array.from({length: 256}, (_, index) => {
    let crc = index;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    return crc >>> 0;
});

function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    return (crc ^ 0xffffffff) >>> 0;
}

// A small ZIP32 writer (stored files, no dependencies). PNG is already compressed.
// Every entry has a local header, CRC32 and matching central directory record.
export function createJar(files) {
    if (files.length > 65535) throw new Error('Too many files for a ZIP32 archive.');
    const chunks = [], directory = [];
    let offset = 0, directorySize = 0;
    for (const [path, bytes] of files) {
        const name = encoder.encode(path);
        if (name.length > 65535 || bytes.length > 0xffffffff || offset + bytes.length + 30 + name.length > 0xffffffff) throw new Error('Garage archive is too large for ZIP32.');
        const crc = crc32(bytes);
        const local = new Uint8Array(30 + name.length);
        const l = new DataView(local.buffer);
        l.setUint32(0, 0x04034b50, true);
        l.setUint16(4, 20, true);
        l.setUint16(6, 0x0800, true); // UTF-8 filenames.
        l.setUint16(12, 33, true); // DOS date: 1980-01-01.
        l.setUint32(14, crc, true);
        l.setUint32(18, bytes.length, true);
        l.setUint32(22, bytes.length, true);
        l.setUint16(26, name.length, true);
        local.set(name, 30);
        chunks.push(local, bytes);

        const central = new Uint8Array(46 + name.length);
        const c = new DataView(central.buffer);
        c.setUint32(0, 0x02014b50, true);
        c.setUint16(4, 20, true);
        c.setUint16(6, 20, true);
        c.setUint16(8, 0x0800, true);
        c.setUint16(14, 33, true);
        c.setUint32(16, crc, true);
        c.setUint32(20, bytes.length, true);
        c.setUint32(24, bytes.length, true);
        c.setUint16(28, name.length, true);
        c.setUint32(42, offset, true);
        central.set(name, 46);
        directory.push(central);
        directorySize += central.length;
        offset += local.length + bytes.length;
    }
    if (offset + directorySize + 22 > 0xffffffff) throw new Error('Garage archive is too large for ZIP32.');
    const end = new Uint8Array(22);
    const e = new DataView(end.buffer);
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, files.length, true);
    e.setUint16(10, files.length, true);
    e.setUint32(12, directorySize, true);
    e.setUint32(16, offset, true);
    return new Blob([...chunks, ...directory, end], {type: 'application/java-archive'});
}

export function buildGaragePack(entries, id, version, options) {
    const {packID, files} = createGaragePackFiles(entries, id, version, options);
    // Keep the installed 1.12.2 filename unchanged; distinguish the modern archive.
    const versionSuffix = version === '1.16.5' ? '-1.16.5' : '';
    return { filename: 'My_Garage-' + packID + '-1.0.0' + versionSuffix + '.jar', blob: createJar(files) };
}
