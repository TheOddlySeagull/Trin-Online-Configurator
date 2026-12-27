import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'; 
import { addTextureToModel } from './three_model_viewer.js';
import { resolveAssetURL } from './asset_path.js';

// ######################################################################

// Global variables of camera position and rotation
export var camera_position = {
  x: 6,
  y: 4,
  z: 7
};

export var camera_rotation = {
  x: 0,
  y: 0,
  z: 0
};

// Camera state belongs to a particular preview, not to the entire garage.
const renderViews = new WeakMap();

// A bounding sphere stays within the frame at any orbit angle.
export function getFitDistance(radius, fov, aspect) {
  const vertical = fov * Math.PI / 360;
  const horizontal = Math.atan(Math.tan(vertical) * aspect);
  return Math.max(radius, 0.01) * 1.12 / Math.sin(Math.min(vertical, horizontal));
}

// Function to create the render panel
export function createRenderPanel(model, obj_texture = model.obj_texture, previousPanel = null) {
  const previous = renderViews.get(previousPanel)?.();
  const savedView = previous?.modelURL === resolveAssetURL(model.obj) ? previous : null;
  const renderPanel = document.createElement("div");
  renderPanel.classList.add("configurator-central-model-render-panel");
  // Add renderer id
  renderPanel.id = "configurator-central-model-render-panel";

  // The actual panel dimensions are measured after attachment.

  // Create the scene
  const scene = new THREE.Scene();

  // Create the camera
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
  camera.position.set(6, 4, 7);

  // Set the scene origin
  scene.position.z = -2;
  scene.position.y = 1.5;

  // Create the renderer
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch (error) {
    console.error('3D preview unavailable:', error);
    const message = document.createElement('p');
    message.textContent = '3D preview is unavailable. Enable WebGL or hardware acceleration in your browser. You can still edit and save your configuration.';
    const preview = document.createElement('img');
    preview.src = resolveAssetURL(obj_texture);
    preview.alt = 'Configured vehicle texture';
    preview.style.maxWidth = '100%';
    preview.style.imageRendering = 'pixelated';
    renderPanel.append(message, preview);
    return renderPanel;
  }
  // Add the renderer to the div
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.domElement.setAttribute("aria-label", "Interactive vehicle preview");
  renderPanel.appendChild(renderer.domElement);

  // Load the 3D model
  let disposed = false;
  const loader = new OBJLoader();
  const modelURL = resolveAssetURL(model.obj);
  loader.load(
    modelURL,
    (object) => {
      if (disposed) {
        disposeModel(object);
        return;
      }
      // Add the texture to the model
      try {
        addTextureToModel(object, obj_texture);
      } catch (e) {
        console.error('Error applying texture to model:', obj_texture, e);
      }
      scene.add(object);
      scene.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(object);
      if (!bounds.isEmpty()) {
        sphere = bounds.getBoundingSphere(new THREE.Sphere());
        frameVehicle();
      }
    },
    undefined,
    (err) => {
      console.error('Failed to load OBJ model:', modelURL, err);
    }
  );

  // Add some lighting
  const ambientLight = new THREE.AmbientLight(0xe0e0e0, 1);
  scene.add(ambientLight);

  // Add a directional light
  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
  directionalLight.position.set(1, 1, 1).normalize();
  scene.add(directionalLight);

  // Add controls for camera manipulation
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05; // Same orbit inertia as the bicycle preview
  controls.enableZoom = true;

  const tools = document.createElement('div');
  tools.className = 'vehicle-view-tools';
  const hint = document.createElement('span');
  hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Drag to rotate · Pinch to zoom' : 'Drag to rotate · Scroll to zoom';
  const reset = document.createElement('button');
  reset.className = 'sub-button';
  reset.type = 'button';
  reset.textContent = 'Reset view';
  reset.disabled = true;
  reset.onclick = () => {
    if (!sphere || !fitDistance) return;
    controls.target.copy(sphere.center);
    camera.position.set(6, 4, 7).normalize().multiplyScalar(fitDistance).add(controls.target);
    controls.update();
  };
  tools.append(hint, reset);
  renderPanel.append(tools);

  let sphere = null;
  let fitDistance = 0;
  let lastWidth = 0, lastHeight = 0;

  // Carry the current view across paint/interior updates, including panning.
  renderViews.set(renderPanel, () => fitDistance ? {
    modelURL, fitDistance,
    position: camera.position.clone(),
    target: controls.target.clone()
  } : savedView);

  function frameVehicle() {
    if (!sphere || !lastWidth || !lastHeight) return;
    const distance = getFitDistance(sphere.radius, camera.fov, camera.aspect);
    if (!fitDistance) {
      if (savedView) {
        controls.target.copy(savedView.target);
        camera.position.copy(savedView.position).sub(savedView.target)
          .multiplyScalar(distance / savedView.fitDistance).add(controls.target);
      } else {
        controls.target.copy(sphere.center);
        camera.position.set(6, 4, 7).normalize().multiplyScalar(distance).add(controls.target);
      }
    } else {
      // Preserve the user's zoom relative to the fit when the panel resizes.
      camera.position.sub(controls.target).multiplyScalar(distance / fitDistance).add(controls.target);
    }
    fitDistance = distance;
    reset.disabled = false;
    camera.near = Math.min(0.1, Math.max(0.001, sphere.radius / 1000));
    camera.far = Math.max(1000, distance * 10);
    camera.updateProjectionMatrix();
    controls.update();
  }

  // Listen for camera changes
  controls.addEventListener('change', () => {
    // Update camera_position and camera_rotation
    camera_position.x = camera.position.x;
    camera_position.y = camera.position.y;
    camera_position.z = camera.position.z;
    camera_rotation.x = camera.rotation.x;
    camera_rotation.y = camera.rotation.y;
    camera_rotation.z = camera.rotation.z;
  });


  // Make background color
  renderer.setClearColor(0x000000, 0.75);

  // Adjust the renderer when the window size changes
  function resize() {
    // Get the current width and height of the div container
    const width = renderPanel.clientWidth;
    const height = renderPanel.clientHeight;
    if (!width || !height || (width === lastWidth && height === lastHeight)) return;
    lastWidth = width;
    lastHeight = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    frameVehicle();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(renderPanel);

  // Paint changes replace the panel; release its resources instead of
  // leaving previous renderers and animation loops running in the background.
  function disposeModel(object) {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    object.traverse(child => {
      if (child.geometry) geometries.add(child.geometry);
      for (const material of [].concat(child.material || [])) {
        materials.add(material);
        if (material.map) textures.add(material.map);
      }
    });
    textures.forEach(texture => texture.dispose());
    materials.forEach(material => material.dispose());
    geometries.forEach(geometry => geometry.dispose());
  }

  function animate() {
    if (!renderPanel.isConnected) {
      disposed = true;
      resizeObserver.disconnect();
      controls.dispose();
      disposeModel(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      return;
    }
    if (!lastWidth || !lastHeight) resize(); // Measure after attachment.
    controls.update();
    if (!document.hidden) renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  // The caller attaches the panel before the next browser frame.
  requestAnimationFrame(animate);

  return renderPanel;
}
