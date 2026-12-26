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

// Function to create the render panel
export function createRenderPanel(model, obj_texture = model.obj_texture) {
  const renderPanel = document.createElement("div");
  renderPanel.classList.add("configurator-central-model-render-panel");
  // Add renderer id
  renderPanel.id = "configurator-central-model-render-panel";

  // Set the desired width and height
  const panelWidth = innerWidth
  const panelHeight = innerHeight

  // Make it fill the maximum space
  renderPanel.style.width = panelWidth + "px";
  renderPanel.style.height = panelHeight + "px";

  // Create the scene
  const scene = new THREE.Scene();

  // Create the camera
  const camera = new THREE.PerspectiveCamera(50, panelWidth / panelHeight, 0.1, 1000);
  camera.position.x = camera_position.x;
  camera.position.y = camera_position.y;
  camera.position.z = camera_position.z;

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
  renderer.setSize(panelWidth, panelHeight); // Set renderer size to match the panel size
  // Add the renderer to the div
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
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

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
      window.removeEventListener('resize', resize);
      controls.dispose();
      disposeModel(scene);
      renderer.dispose();
      return;
    }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  // The caller attaches the panel before the next browser frame.
  requestAnimationFrame(animate);

  return renderPanel;
}
