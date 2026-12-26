import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { resolveAssetURL } from './asset_path.js';
import { composeInventoryIcon } from './inventory_icon.js';
import { loadCustomWraps } from './custom_wraps.js';
import { buildTestPack, isTestExportVehicle, TEST_VEHICLE } from './minecraft_pack_export.js';

export { isTestExportVehicle };

function pngBlob(canvas) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not render the inventory icon.')), 'image/png');
    });
}

// Render a fixed, transparent 128px icon from the same model and saved texture
// as the configurator. Independent from the user's current orbit/zoom.
async function renderInventoryIcon(model, textureBlob) {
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

        renderer = new THREE.WebGLRenderer({alpha: true, antialias: false, preserveDrawingBuffer: true});
        renderer.setSize(TEST_VEHICLE.iconSize, TEST_VEHICLE.iconSize);
        renderer.setClearColor(0x000000, 0);
        renderer.render(scene, camera);
        const size = TEST_VEHICLE.iconSize;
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
        renderer?.dispose();
        renderer?.forceContextLoss();
    }
}

export async function downloadTestMinecraftPack(configuration, model) {
    if (!isTestExportVehicle(model) || !isTestExportVehicle(configuration)) {
        throw new Error('Only the Heavorum Crew Cab Dually is supported by this test.');
    }
    if (!configuration.texture_url) throw new Error('This configuration has no saved texture.');
    const response = await fetch(resolveAssetURL(configuration.texture_url));
    if (!response.ok) throw new Error('Could not load the saved texture (HTTP ' + response.status + ').');
    const texture = new Uint8Array(await response.arrayBuffer());
    const textureBlob = new Blob([texture], {type: 'image/png'});
    const icon = await renderInventoryIcon(model, textureBlob);
    const {filename, blob} = buildTestPack(configuration, texture, icon, loadCustomWraps());

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
