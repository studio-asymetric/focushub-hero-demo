import * as THREE from "three";
import vertexShader from "./shaders/vertex.glsl?raw";
import noiseShader from "./shaders/noise.glsl?raw";
import mistShader from "./shaders/mist.glsl?raw";

const PAPER = "#f3efe8";

const WEIGHTS = [0.057, 0.216, 0.073, 0.283, 0.065, 0.174, 0.132];

const BLOBS = [
  { home: [0, 0, 0.12], color: "#ff5a2c", mix: 0.0, shape: [12, 13.2, 0.2, 1.55] },
  { home: [0, 0, -0.04], color: "#ff3f66", mix: 0.0, shape: [28, 30, -0.4, 1.2] },
  { home: [0, 0, 0.08], color: "#ffc14d", mix: 0.0, shape: [26, 24, 0.7, 1.15] },
  { home: [0, 0, -0.08], color: "#ee6d98", mix: 0.0, shape: [30, 27, 0.35, 1.12] },
  { home: [0, 0, 0.0], color: "#ffd7c2", mix: 0.2, shape: [3.4, 3.8, 0.1, 0.28] },
  { home: [0, 0, 0.02], color: "#ff8a50", mix: 0.1, shape: [5.2, 5.6, 0.2, 0.16] },
  { home: [0, 0, 0.0], color: "#ff7444", mix: 0.14, shape: [4.8, 4.2, -0.2, 0.12] },
];

const EASE = [1.8, 1.55, 1.35, 1.2];
const ENTRANCE = [
  [0.5, 0.08],
  [-0.46, 0.16],
  [0.1, 0.48],
  [-0.12, -0.44],
];

const PALETTE = ["#ff5a2c", "#ff3f66", "#ffc14d", "#ee6d98", "#ffd7c2", "#ff8a50", "#ff7444"];

const RATIOS = [
  [
    [0, 0, 1.55],
    [1, 0, 1.2],
    [2, 0, 1.15],
    [3, 0, 1.12],
    [4, 0.2, 0.28],
    [5, 0.1, 0.16],
    [6, 0.14, 0.12],
  ],
  [
    [2, 0, 1.7],
    [3, 0, 1.35],
    [0, 0.05, 0.72],
    [1, 0, 0.58],
    [2, 0.16, 0.36],
    [4, 0.1, 0.22],
    [5, 0.08, 0.12],
  ],
  [
    [3, 0, 1.65],
    [1, 0, 1.3],
    [2, 0, 0.82],
    [0, 0.06, 0.48],
    [3, 0.18, 0.32],
    [4, 0.08, 0.18],
    [6, 0.1, 0.14],
  ],
  [
    [1, 0, 1.62],
    [0, 0, 1.38],
    [2, 0.04, 0.7],
    [3, 0.05, 0.55],
    [1, 0.16, 0.3],
    [5, 0.06, 0.2],
    [4, 0.12, 0.14],
  ],
];

function mistColor(hex, amount) {
  const color = new THREE.Color(hex);
  color.lerp(new THREE.Color(PAPER), amount);
  return color;
}

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  alpha: false,
  powerPreference: "high-performance",
});
renderer.setClearColor(PAPER, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.domElement.setAttribute("aria-hidden", "true");
document.body.prepend(renderer.domElement);

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const scene = new THREE.Scene();
const noiseScene = new THREE.Scene();

const noiseTarget = new THREE.WebGLRenderTarget(256, 256, {
  depthBuffer: false,
  stencilBuffer: false,
  magFilter: THREE.LinearFilter,
  minFilter: THREE.LinearFilter,
});
noiseTarget.texture.wrapS = THREE.MirroredRepeatWrapping;
noiseTarget.texture.wrapT = THREE.MirroredRepeatWrapping;
noiseTarget.texture.magFilter = THREE.LinearFilter;
noiseTarget.texture.minFilter = THREE.LinearFilter;
noiseTarget.texture.generateMipmaps = false;
noiseTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;

const noiseUniforms = {
  uTime: { value: 0 },
  uNoiseScaleX: { value: 2.4 },
  uNoiseScaleY: { value: 3.1 },
  uWarpSpeed: { value: 0.18 },
};

noiseScene.add(
  new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader,
      fragmentShader: noiseShader,
      uniforms: noiseUniforms,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    }),
  ),
);

const uniforms = {
  uResolution: { value: new THREE.Vector2(1, 1) },
  uPixelRatio: { value: 1 },
  uTime: { value: 0 },
  uMotion: { value: reducedMotion ? 0 : 1 },
  uFollow: { value: BLOBS.map(() => new THREE.Vector2()) },
  uFieldScale: { value: 700 },
  uSpread: { value: 2.05 },
  uRadial: { value: 0.34 },
  uWarp: { value: 0.12 },
  uFocus: { value: new THREE.Vector2() },
  uPointer: { value: new THREE.Vector2() },
  uClick: { value: 8 },
  uBg: { value: new THREE.Color(PAPER) },
  uWeights: { value: WEIGHTS },
  uHome: { value: BLOBS.map((blob) => new THREE.Vector3(...blob.home)) },
  uColor: { value: BLOBS.map((blob) => mistColor(blob.color, blob.mix)) },
  uNext: { value: BLOBS.map((blob) => mistColor(blob.color, blob.mix)) },
  uNextWeight: { value: BLOBS.map((blob) => blob.shape[3]) },
  uShape: { value: BLOBS.map((blob) => new THREE.Vector4(...blob.shape)) },
  uNoise: { value: noiseTarget.texture },
};

scene.add(
  new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader,
      fragmentShader: mistShader,
      uniforms,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    }),
  ),
);

const mouse = new THREE.Vector2();
const glare = new THREE.Vector2();
const aims = EASE.map(() => new THREE.Vector2());
const hub = document.querySelector(".hub");
let ratioIndex = 0;
let ratioPending = false;
const placed = [false, false, false, false];

function stageRatio(index) {
  RATIOS[index].forEach(([paletteIndex, mix, weight], blob) => {
    uniforms.uNext.value[blob].copy(mistColor(PALETTE[paletteIndex], mix));
    uniforms.uNextWeight.value[blob] = weight;
  });
}

function commitRatio() {
  uniforms.uColor.value.forEach((color, blob) => color.copy(uniforms.uNext.value[blob]));
  uniforms.uShape.value.forEach((shape, blob) => {
    shape.w = uniforms.uNextWeight.value[blob];
  });
  ratioPending = false;
}

function followRule(index, source, out) {
  if (index === 0) out.copy(source);
  else if (index === 1) out.set(-source.x, -source.y);
  else if (index === 2) out.set(source.y, source.x);
  else out.set(-source.y, -source.x);
}

window.addEventListener("pointermove", (event) => {
  const focus = uniforms.uFocus.value;
  const field = uniforms.uFieldScale.value;
  mouse.set(
    (event.clientX - window.innerWidth * 0.5 - focus.x) / field,
    (window.innerHeight * 0.5 - event.clientY - focus.y) / field,
  );
});

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  uniforms.uResolution.value.set(width, height);
  uniforms.uPixelRatio.value = pixelRatio;
  const wide = width >= 860;
  uniforms.uFocus.value.set(wide ? width * 0.16 : 0, wide ? height * 0.02 : height * 0.1);
  uniforms.uFieldScale.value = Math.min(width, height) * (wide ? 0.72 : 0.86);
  const focus = uniforms.uFocus.value;
  hub.style.left = `${width * 0.5 + focus.x}px`;
  hub.style.top = `${height * 0.5 - focus.y}px`;
}

hub.addEventListener("click", () => {
  if (ratioPending) commitRatio();
  ratioIndex = (ratioIndex + 1) % RATIOS.length;
  stageRatio(ratioIndex);
  if (reducedMotion) {
    commitRatio();
    return;
  }
  ratioPending = true;
  placed.fill(false);
  uniforms.uClick.value = 0;
});

window.addEventListener("resize", resize);
resize();

let previousTime = performance.now();

renderer.setAnimationLoop((now) => {
  const time = now * 0.001;
  const delta = Math.min((now - previousTime) / 1000, 0.05);
  previousTime = now;
  uniforms.uTime.value = time;
  if (uniforms.uClick.value < 8) uniforms.uClick.value += delta;
  if (ratioPending && uniforms.uClick.value >= 1.5) commitRatio();
  if (!reducedMotion) glare.lerp(mouse, 1 - Math.exp(-4.2 * delta));
  uniforms.uPointer.value.copy(glare);

  if (!reducedMotion) {
    const spots = uniforms.uFollow.value;
    const click = uniforms.uClick.value;
    for (let index = 0; index < EASE.length; index += 1) {
      const awakenStart = 0.48 + index * 0.143;
      if (ratioPending && !placed[index] && click >= awakenStart && click < 1.5) {
        spots[index].set(ENTRANCE[index][0], ENTRANCE[index][1]);
        placed[index] = true;
      }
      followRule(index, mouse, aims[index]);
      spots[index].lerp(aims[index], 1 - Math.exp(-EASE[index] * delta));
    }
  }

  noiseUniforms.uTime.value = time;
  renderer.setRenderTarget(noiseTarget);
  renderer.render(noiseScene, camera);
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);
});
