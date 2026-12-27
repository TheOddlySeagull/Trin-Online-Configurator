import { estimateWrapDyes } from './wrap_dye_palette.js';
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { resolveAssetURL } from './asset_path.js';
import { composeInventoryIcon } from './inventory_icon.js';
import { loadCustomWraps } from './custom_wraps.js';
import { buildGaragePack, isExportVehicle, planGarageExport, validateExportTexture, collectMissingWrapRolls, ICON_SIZE } from './minecraft_pack_export.js';
import { get_vehicle_model, factoryWraps } from './data.js';

export { isExportVehicle };

function pngBlob(canvas) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not render the inventory icon.')), 'image/png');
    });
}

// Render a fixed, transparent 128px icon from the same model and saved texture
// as the configurator. Independent from the user's current orbit/zoom.
async function renderInventoryIcon(model, textureBlob, sharedRenderer = null) {
    const url = URL.createObjectURL(textureBlob);
    let object, texture, renderer;
    try {
        object = await new OBJLoader().loadAsync(resolveAssetURL(model.obj));
        texture = await new THREE.TextureLoader().loadAsync(url);
        texture.encoding = THREE.sRGBEncoding;
        texture.magFilter = THREE.NearestFilter;
        texture.minFilter = THREE.NearestFilter;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        object.traverse(child => {
            if (child.isMesh) {
                for (const material of [].concat(child.material)) {
                    material.map = texture;
                    material.transparent = false;
                    material.alphaTest = 0.5;
                    material.needsUpdate = true;
                }
            }
        });

        const scene = new THREE.Scene();
        scene.add(object);
        scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(object);
        if (box.isEmpty()) throw new Error('The vehicle model is empty.');
        const sphere = box.getBoundingSphere(new THREE.Sphere());
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, Math.max(100, sphere.radius * 10));
        camera.position.set(6, 4, 7).normalize().multiplyScalar(sphere.radius * 3).add(sphere.center);
        camera.lookAt(sphere.center);
        camera.updateMatrixWorld(true);

        // Project the bounding-box corners to fit the vehicle from this angle.
        let extent = 0;
        for (const x of [box.min.x, box.max.x]) {
            for (const y of [box.min.y, box.max.y]) {
                for (const z of [box.min.z, box.max.z]) {
                    const point = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
                    extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y));
                }
            }
        }
        extent = Math.max(extent * 1.12, 0.01);
        camera.left = camera.bottom = -extent;
        camera.right = camera.top = extent;
        camera.updateProjectionMatrix();

        scene.add(new THREE.AmbientLight(0xe0e0e0, 1));
        const light = new THREE.DirectionalLight(0xffffff, 0.5);
        light.position.set(1, 1, 1).normalize();
        scene.add(light);

        renderer = sharedRenderer || createIconRenderer();
        renderer.setSize(ICON_SIZE, ICON_SIZE);
        renderer.setClearColor(0x000000, 0);
        renderer.render(scene, camera);
        const size = ICON_SIZE;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d', {willReadFrequently: true});
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(renderer.domElement, 0, 0);
        const vehicle = ctx.getImageData(0, 0, size, size);

        const logo = new Image();
        logo.src = new URL('./img/trin_item_overlay.png', import.meta.url).href;
        await logo.decode();
        if (logo.naturalWidth !== size || logo.naturalHeight !== size) {
            throw new Error('The Trin logo overlay has an unexpected size.');
        }
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(logo, 0, 0);
        const overlay = ctx.getImageData(0, 0, size, size);
        const result = ctx.createImageData(size, size);
        result.data.set(composeInventoryIcon(vehicle.data, overlay.data, size));
        ctx.putImageData(result, 0, 0);
        return new Uint8Array(await (await pngBlob(canvas)).arrayBuffer());
    } finally {
        URL.revokeObjectURL(url);
        if (object) {
            const geometries = new Set(), materials = new Set();
            object.traverse(child => {
                if (child.geometry) geometries.add(child.geometry);
                if (child.material) [].concat(child.material).forEach(material => materials.add(material));
            });
            geometries.forEach(geometry => geometry.dispose());
            materials.forEach(material => material.dispose());
        }
        texture?.dispose();
        if (!sharedRenderer) {
            renderer?.dispose();
            renderer?.forceContextLoss();
        }
    }
}

function createIconRenderer() {
    return new THREE.WebGLRenderer({alpha: true, antialias: false, preserveDrawingBuffer: true});
}

async function prepareVehicle(configuration, model, renderer = null) {
    if (!isExportVehicle(model) || !isExportVehicle(configuration)) {
        throw new Error('This vehicle is not supported for Minecraft export.');
    }
    if (!configuration.texture_url) throw new Error('This configuration has no saved texture.');
    const response = await fetch(resolveAssetURL(configuration.texture_url));
    if (!response.ok) throw new Error('Could not load the saved texture (HTTP ' + response.status + ').');
    const texture = new Uint8Array(await response.arrayBuffer());
    validateExportTexture(configuration, texture);
    const textureBlob = new Blob([texture], {type: 'image/png'});
    const icon = await renderInventoryIcon(model, textureBlob, renderer);
    return {configuration, texture, icon};
}

// The magenta pixels in these two templates are precisely the roll material
// (the union of differing pixels in the original coal and gold TPP assets).
// Metal holder, transparent background and silhouette remain untouched.
async function loadImage(source) {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = source;
    await image.decode();
    return image;
}

async function applyWrapToTemplate(pattern, templateName, bounds) {
    const template = await loadImage(new URL('./img/' + templateName + '.png', import.meta.url).href);
    const canvas = document.createElement('canvas');
    canvas.width = template.naturalWidth;
    canvas.height = template.naturalHeight;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(template, 0, 0);
    const base = ctx.getImageData(0, 0, canvas.width, canvas.height);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Fit the pattern to the visible material region instead of downscaling
    // it over the mostly empty 128x128 model atlas.
    ctx.drawImage(pattern, ...bounds);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < base.data.length; i += 4) {
        if (base.data[i] === 255 && base.data[i+1] === 0 && base.data[i+2] === 255 && base.data[i+3] === 255) {
            // Decor UV and icon need opaque material; transparent uploads
            // are composited onto white rather than leaving holes.
            const alpha = pixels.data[i+3] / 255;
            for (let channel = 0; channel < 3; channel++) {
                base.data[i+channel] = Math.round(pixels.data[i+channel]*alpha + 255*(1-alpha));
            }
        }
    }
    ctx.putImageData(base, 0, 0);
    return new Uint8Array(await (await pngBlob(canvas)).arrayBuffer());
}

// Analyze the source, not the finished roll icon: its metal holder and
// transparent atlas padding would skew the dye recipe toward gray/black.
function analyzeWrapDyes(pattern) {
    const scale = Math.min(1, 128 / Math.max(pattern.naturalWidth, pattern.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(pattern.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(pattern.naturalHeight * scale));
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pattern, 0, 0, canvas.width, canvas.height);
    return estimateWrapDyes(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
}

async function prepareWrapAssets(configuration, customWraps, cache = new Map()) {
    for (const roll of collectMissingWrapRolls([configuration], customWraps)) {
        const previous = cache.get(roll.suffix);
        if (previous) {
            if (previous.finish !== roll.finish) throw new Error('Conflicting wrap names: ' + roll.name);
            continue;
        }
        const source = factoryWraps.find(wrap => wrap.name === roll.finish)?.texture || roll.finish;
        try {
            const pattern = await loadImage(resolveAssetURL(source));
            const [texture, icon] = await Promise.all([
                applyWrapToTemplate(pattern, 'wrap_roll_texture_template', [1,17,76,47]),
                applyWrapToTemplate(pattern, 'wrap_roll_icon_template', [8,5,37,56]),
            ]);
            const dyes = roll.extraMaterialLists ? undefined : analyzeWrapDyes(pattern);
            cache.set(roll.suffix, {finish: roll.finish, texture, icon, dyes});
        } catch (error) {
            throw new Error('Could not generate wrap roll for ' + roll.name + ': ' + error.message);
        }
    }
    return cache;
}

function downloadPack({filename, blob}) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// The garage has one stable pack identity per browser, independently of any
// individual saved configuration. Re-exporting replaces the same JAR.
function garagePackID() {
    const key = 'trin_garage_export_id';
    let id = localStorage.getItem(key);
    if (!id || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
        id = crypto.randomUUID();
        localStorage.setItem(key, id);
    }
    return id;
}

export async function downloadGarageMinecraftPack(configurations, version, onProgress, autoDownload) {
    let dictionary;
    if (version === '1.16.5') {
        const response = await fetch(new URL('./utils/minecraft_id_dictionary.json', import.meta.url));
        if (!response.ok) throw new Error('Cannot load the Trin-Pack-Utils ID dictionary (' + response.status + ').');
        dictionary = await response.json();
    }
    const customWraps = loadCustomWraps();
    const {entries, skipped} = planGarageExport(configurations, customWraps);
    const prepared = [];
    const wrapAssets = new Map();
    let renderer;
    try {
        if (entries.length) renderer = createIconRenderer();
        for (let i = 0; i < entries.length; i++) {
            const {configuration} = entries[i];
            const name = configuration.name || configuration.model;
            onProgress(i + 1, entries.length, name);
            try {
                const model = get_vehicle_model(configuration);
                const vehicle = await prepareVehicle(configuration, model, renderer);
                await prepareWrapAssets(configuration, customWraps, wrapAssets);
                prepared.push(vehicle);
            } catch (error) {
                skipped.push({name, reason: error.message});
            }
            // Yield between vehicles so progress can paint in large garages.
            await new Promise(resolve => setTimeout(resolve, 0));
        }
    } finally {
        renderer?.dispose();
        renderer?.forceContextLoss();
    }

    const pack = prepared.length ? buildGaragePack(prepared, garagePackID(), version, {customWraps, wrapAssets, dictionary}) : null;
    if (pack && autoDownload) downloadPack(pack);
    return {exported: prepared.length, skipped, total: configurations.length, pack};
}
