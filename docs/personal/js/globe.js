/* Spinning TOC globe.
 * Same construction as the dissertation defence slides: an equirectangular
 * texture on a Phong sphere, plus a thin additive atmosphere.
 * Textures are 2160×1080 and already contain land (grey) and empty ocean.
 */

import * as THREE from "three";

const LAYERS = {
  prediction: {
    url: "assets/toc.png",
    caption:
      "Predicted total organic carbon in surface sediments, in weight percent. The texture is the equirectangular globe from the dissertation: viridis from 0 to 2 wt %, grey for land, dark water where the grid has no prediction. Drag to turn it. Arrow keys rotate it.",
  },
  measurements: {
    url: "assets/toc_labels.png",
    caption:
      "TOC measurements drawn on the same colour scale as the prediction. Sampling clusters on continental shelves and along ship tracks, which is why a random test error is not the same thing as skill in the unsampled ocean. Drag to turn the globe.",
  },
};

const canvas = document.getElementById("globe");
const caption = document.getElementById("globe-caption");
const fallback = document.querySelector(".globe-fallback");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
if ("outputColorSpace" in renderer && THREE.SRGBColorSpace) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
camera.position.set(0, 0.05, 4.5);

scene.add(new THREE.AmbientLight(0xffffff, 0.95));
const key = new THREE.DirectionalLight(0xffffff, 0.5);
key.position.set(4, 2.5, 5);
scene.add(key);
const rim = new THREE.DirectionalLight(0x6ea8d4, 0.22);
rim.position.set(-3, 1, -4);
scene.add(rim);

const radius = 1.05;
const globe = new THREE.Mesh(
  new THREE.SphereGeometry(radius, 72, 72),
  new THREE.MeshPhongMaterial({ shininess: 8, specular: 0x0a1a2a, color: 0x10202c })
);
globe.rotation.y = 0.4;
scene.add(globe);

const atmosphere = new THREE.Mesh(
  new THREE.SphereGeometry(radius * 1.04, 48, 48),
  new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { c: { value: new THREE.Color(0x3aa0ff) } },
    vertexShader: `
      varying vec3 vN;
      void main() {
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vN;
      uniform vec3 c;
      void main() {
        float i = pow(0.65 - dot(vN, vec3(0.0, 0.0, 1.0)), 2.0);
        gl_FragColor = vec4(c, clamp(i, 0.0, 1.0) * 0.55);
      }`,
  })
);
scene.add(atmosphere);

let spinning = !reduceMotion;
let dragging = false;
let lastX = 0;
const loader = new THREE.TextureLoader();
let activeTexture = null;

function resize() {
  const w = Math.max(1, Math.floor(canvas.clientWidth));
  const h = Math.max(1, Math.floor(canvas.clientHeight));
  const pr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
}

function frame() {
  resize();
  if (spinning && !dragging) globe.rotation.y += 0.0032;
  atmosphere.rotation.y = globe.rotation.y;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function applyTexture(tex) {
  if ("colorSpace" in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  globe.material.map = tex;
  globe.material.needsUpdate = true;
  if (activeTexture) activeTexture.dispose();
  activeTexture = tex;
}

function showLayer(name) {
  const layer = LAYERS[name];
  if (!layer) return;
  caption.textContent = layer.caption;
  loader.load(
    layer.url,
    (tex) => applyTexture(tex),
    undefined,
    () => {
      caption.textContent = "The TOC texture did not load. Refresh the page and try again.";
    }
  );
}

canvas.addEventListener("pointerdown", (event) => {
  dragging = true;
  lastX = event.clientX;
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointerup", () => { dragging = false; });
canvas.addEventListener("pointercancel", () => { dragging = false; });
canvas.addEventListener("pointermove", (event) => {
  if (!dragging) return;
  const dx = event.clientX - lastX;
  lastX = event.clientX;
  globe.rotation.y += dx * 0.005;
});

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") globe.rotation.y -= 0.08;
  if (event.key === "ArrowRight") globe.rotation.y += 0.08;
});

document.querySelectorAll("[data-layer]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-layer]").forEach((other) => {
      const on = other === button;
      other.classList.toggle("is-active", on);
      other.setAttribute("aria-pressed", on ? "true" : "false");
    });
    showLayer(button.dataset.layer);
  });
});

const spinButton = document.querySelector("[data-spin]");
if (reduceMotion) {
  spinButton.textContent = "Spin";
  spinButton.setAttribute("aria-pressed", "false");
}
spinButton.addEventListener("click", () => {
  spinning = !spinning;
  spinButton.textContent = spinning ? "Pause" : "Spin";
  spinButton.setAttribute("aria-pressed", spinning ? "true" : "false");
});

const initial = location.hash === "#measurements" ? "measurements" : "prediction";
document.querySelectorAll("[data-layer]").forEach((button) => {
  const on = button.dataset.layer === initial;
  button.classList.toggle("is-active", on);
  button.setAttribute("aria-pressed", on ? "true" : "false");
});

try {
  showLayer(initial);
  requestAnimationFrame(frame);
} catch (err) {
  console.error(err);
  canvas.hidden = true;
  fallback.hidden = false;
}
