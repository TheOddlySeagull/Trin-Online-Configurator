// Browser-side proof of concept for Minecraft Forge 1.12.2 / Immersive Vehicles.
// Only the Heavorum is enabled until the generated pack is verified in-game.
export const TEST_VEHICLE = {
    packID: 'iv_tcp_v3_civil',
    systemName: 'trin_heavorum_crewcab_dually',
    modelName: 'trin_heavorum_crewcab_dually',
    textureSize: 512,
    iconSize: 128,
};

const encoder = new TextEncoder();
const templateID = 'trin_garage_' + '0'.repeat(32);
// Java 8 class compiled from scripts/forge1122/ForgePackLoader.java.
// It contains only an empty constructor and the Forge @Mod annotation.
const loaderTemplate = 'yv66vgAAADQAFgoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBwAIAQA8dHJpbl9nYXJhZ2VfMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAvRm9yZ2VQYWNrTG9hZGVyAQAEQ29kZQEAGVJ1bnRpbWVWaXNpYmxlQW5ub3RhdGlvbnMBACNMbmV0L21pbmVjcmFmdGZvcmdlL2ZtbC9jb21tb24vTW9kOwEABW1vZGlkAQAsdHJpbl9nYXJhZ2VfMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDABAARuYW1lAQAXVHJpbiBHYXJhZ2UgVGVzdCBFeHBvcnQBAAd2ZXJzaW9uAQAFMS4wLjABAAxkZXBlbmRlbmNpZXMBAExyZXF1aXJlZC1hZnRlcjptdHNAWzI0LjAuMCwpO3JlcXVpcmVkLWFmdGVyOml2X3RjcF92MztyZXF1aXJlZC1hZnRlcjppdl90cHA7AQAZYWNjZXB0ZWRNaW5lY3JhZnRWZXJzaW9ucwEACFsxLjEyLjJdACEABwACAAAAAAABAAEABQAGAAEACQAAABEAAQABAAAABSq3AAGxAAAAAAABAAoAAAAfAAEACwAFAAxzAA0ADnMADwAQcwARABJzABMAFHMAFQ==';

export function isTestExportVehicle(model) {
    return model?.minecraft?.packID === TEST_VEHICLE.packID &&
        model.minecraft.systemName === TEST_VEHICLE.systemName;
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

export function createForgeLoader(packID) {
    if (!/^trin_garage_[a-f0-9]{32}$/.test(packID)) throw new Error('Invalid pack ID.');
    const bytes = Uint8Array.from(atob(loaderTemplate), char => char.charCodeAt(0));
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

function validatePNG(bytes, size, label) {
    const signature = [137, 80, 78, 71, 13, 10, 26, 10];
    if (!(bytes instanceof Uint8Array) || bytes.length < 33 ||
        !signature.every((byte, index) => bytes[index] === byte) ||
        String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR') {
        throw new Error(label + ' must be a PNG image.');
    }
    const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (header.getUint32(16) !== size || header.getUint32(20) !== size) {
        throw new Error(label + ' must be ' + size + '×' + size + ' pixels.');
    }
}

function json(value) {
    return encoder.encode(JSON.stringify(value, null, 2) + '\n');
}

// Paths mirror the Gramados Expansion Pack: skin JSON belongs to the new
// pack, but the texture and icon use the original vehicle's resource namespace.
export function createTestPackFiles(configuration, texture, icon, customWraps = []) {
    if (!isTestExportVehicle(configuration)) throw new Error('Test export is only available for the Heavorum Crew Cab Dually.');
    validatePNG(texture, TEST_VEHICLE.textureSize, 'Vehicle texture');
    validatePNG(icon, TEST_VEHICLE.iconSize, 'Inventory icon');
    const uuid = packUUID(configuration.id);
    const packID = 'trin_garage_' + uuid;
    const subName = getSkinSubName(configuration, customWraps);
    const name = String(configuration.name || configuration.model || 'Custom Heavorum').trim().slice(0, 100) || 'Custom Heavorum';
    const target = { packID: TEST_VEHICLE.packID, systemName: TEST_VEHICLE.systemName };
    const resourceName = target.systemName + subName;
    const targetAssets = 'assets/' + target.packID;
    const packAssets = 'assets/' + packID;
    const files = [
        ['META-INF/MANIFEST.MF', encoder.encode('Manifest-Version: 1.0\r\n\r\n')],
        [packID + '/ForgePackLoader.class', createForgeLoader(packID)],
        ['pack.mcmeta', json({ pack: { description: 'Trin Garage Test Export Resources', pack_format: 3 } })],
        ['mcmod.info', json([{modid: packID, name: 'Trin Garage Test Export', version: '1.0.0', mcversion: '1.12.2',
            description: 'Experimental configurator skin export: ' + name}])],
        [packAssets + '/packdefinition.json', json({ packID, packName: 'Trin Garage: ' + name, fileStructure: 0, dependents: [target.packID] })],
        [packAssets + '/jsondefs/skins/' + target.systemName + '.json', json({
            // Legacy general target matches existing Trin extension packs.
            general: { ...target },
            skin: { ...target },
            definitions: [{
                subName,
                modelName: TEST_VEHICLE.modelName,
                name: 'Trin Heavorum Crew Cab Dually - ' + name,
                description: 'Experimental Trin Garage skin. Factory parts and Gray upholstery tone.',
                partTones: ['_gray'],
                // Use the verified factory Glacier White/Gray recipe as a placeholder.
                // Exact custom material and seat-tone mapping is a later step.
                extraMaterialLists: [['mts:iv_tpp.paint_bucket_glacierwhite:0:1', 'mts:iv_tpp.upholstery_pile_gray:0:3']],
            }],
        })],
        [targetAssets + '/textures/vehicles/' + resourceName + '.png', texture],
        [targetAssets + '/textures/items/vehicles/' + resourceName + '.png', icon],
    ];
    return { packID, subName, files };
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
    const chunks = [], directory = [];
    let offset = 0, directorySize = 0;
    for (const [path, bytes] of files) {
        const name = encoder.encode(path);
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
    const end = new Uint8Array(22);
    const e = new DataView(end.buffer);
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, files.length, true);
    e.setUint16(10, files.length, true);
    e.setUint32(12, directorySize, true);
    e.setUint32(16, offset, true);
    return new Blob([...chunks, ...directory, end], {type: 'application/java-archive'});
}

export function buildTestPack(configuration, texture, icon, customWraps = []) {
    const {packID, files} = createTestPackFiles(configuration, texture, icon, customWraps);
    return { filename: packID + '-1.0.0.jar', blob: createJar(files) };
}
