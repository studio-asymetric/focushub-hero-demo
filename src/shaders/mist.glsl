#define TAU 6.283185307179586
#define SLICES 7
#define BLOBS 7

uniform vec2 uResolution;
uniform float uPixelRatio;
uniform float uTime;
uniform float uMotion;
uniform vec2 uFollow[BLOBS];
uniform float uFieldScale;
uniform float uSpread;
uniform float uRadial;
uniform float uWarp;
uniform vec2 uFocus;
uniform vec2 uPointer;
uniform float uClick;
uniform vec3 uBg;
uniform float uWeights[SLICES];
uniform vec3 uHome[BLOBS];
uniform vec3 uColor[BLOBS];
uniform vec3 uNext[BLOBS];
uniform float uNextWeight[BLOBS];
uniform vec4 uShape[BLOBS];
uniform sampler2D uNoise;

in vec2 vUv;
out vec4 fragColor;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float frost(vec2 px) {
  vec2 cell = floor(px);
  float fine = hash(cell);
  float grit = hash(floor(px * 0.5) + vec2(17.0, 5.0));
  float speck = hash(floor(px * 0.25) + vec2(3.0, 11.0));
  return fine * 0.62 + grit * 0.24 + speck * 0.14;
}

float sliceWeight(int index) {
  float n = float(index);
  float base = uWeights[index];
  float phase = n * 1.37 + hash(vec2(n, 1.0)) * TAU;
  float speed = (0.11 + hash(vec2(n, 2.0)) * 0.18) / 3.0;
  float wave = sin(uTime * speed + phase);
  wave += 0.42 * sin(uTime * speed * 0.51 + phase * 1.8);
  wave /= 1.42;
  float swing = 0.28 + hash(vec2(n, 4.0)) * 0.55;
  return max(base * (1.0 + wave * swing), 0.008);
}

float pieAngle(vec2 p) {
  return atan(p.y, p.x) + uTime * 0.08;
}

void findSlice(float ang, out float acc, out float width, out float local) {
  float u = fract(ang / TAU + 0.5);
  float weights[SLICES];
  float sumW = 0.0;

  for (int i = 0; i < SLICES; i++) {
    weights[i] = sliceWeight(i);
    sumW += weights[i];
  }

  acc = 0.0;
  width = 1.0;
  local = 0.5;

  for (int i = 0; i < SLICES; i++) {
    float w = weights[i] / sumW;
    if (u <= acc + w || i == SLICES - 1) {
      width = max(w, 0.0001);
      local = clamp((u - acc) / width, 0.0, 1.0);
      return;
    }
    acc += w;
  }
}

vec2 pieWarp(vec2 p) {
  float r = length(p);
  float acc;
  float width;
  float local;
  findSlice(pieAngle(p), acc, width, local);

  float grow = smoothstep(0.0, 22.0, r);
  float spread = mix(1.0, uSpread * mix(1.18, 0.86, width / 0.16), grow);
  float sampleLocal = 0.5 + (local - 0.5) * spread;
  float sampleAng = (acc + sampleLocal * width - 0.5) * TAU;
  float sampleR = r * (1.0 + (local - 0.5) * uRadial * 2.0 * grow);
  return vec2(cos(sampleAng), sin(sampleAng)) * sampleR;
}

float pieSeam(vec2 p) {
  float r = length(p);
  float acc;
  float width;
  float local;
  findSlice(pieAngle(p), acc, width, local);
  float edgePx = min(local, 1.0 - local) * width * TAU * r;
  return (1.0 - smoothstep(0.05, 0.65, edgePx)) * smoothstep(0.0, 2.0, r);
}

vec3 mist(vec2 uv) {
  vec3 sumC = uBg * 0.5;
  float sumW = 0.5;

  for (int i = 0; i < BLOBS; i++) {
    float n = float(i);
    float spin = uTime * 0.08;
    float cSpin = cos(spin);
    float sSpin = sin(spin);
    vec2 followed = mat2(cSpin, sSpin, -sSpin, cSpin) * uFollow[i];
    vec3 p = vec3(followed, uHome[i].z);
    p.x += sin(uTime * 0.45 + n * 1.7) * 0.012 * uMotion;
    p.y += cos(uTime * 0.38 + n * 2.1) * 0.01 * uMotion;

    float depth = max(2.45 - p.z, 0.8);
    float scale = 2.45 / depth;
    vec2 center = p.xy * scale;
    vec2 d = uv - center;
    float ang = uShape[i].z + uTime * 0.04;
    float cs = cos(ang);
    float sn = sin(ang);
    d = mat2(cs, sn, -sn, cs) * d;

    float done = step(1.5, uClick);
    float presence = 1.0 - smoothstep(0.1, 0.3, uClick);
    float awakenStart = 0.48 + n * 0.143;
    float awakened = smoothstep(awakenStart, awakenStart + 0.16, uClick);
    float life = done > 0.5 ? 1.0 : max(presence, awakened);
    float shutting = (1.0 - done) * (1.0 - awakened);
    float weight = mix(uShape[i].w, uNextWeight[i], awakened * (1.0 - done));
    vec3 shown = mix(uColor[i], uNext[i], awakened * (1.0 - done));
    vec3 tint = mix(shown, vec3(1.0), shutting);

    float e = d.x * d.x * (uShape[i].x / scale) + d.y * d.y * (uShape[i].y / scale);
    float g = exp(-e) * weight * life;
    sumC += tint * g;
    sumW += g;
  }

  return sumC / sumW;
}

float hubGlare(vec2 around) {
  vec2 pointer = uPointer * uFieldScale;
  float pointerDist = length(pointer);
  float near = exp(-pointerDist * pointerDist / 160000.0);
  vec2 aim = pointer / max(pointerDist, 1.0);
  float beat = 0.5 + 0.5 * sin(uTime * 1.7);
  float breathe = mix(1.0, beat, uMotion);
  float radius = mix(12.0, 17.0, breathe);
  vec2 lean = around - aim * (3.0 + near * 5.0) * breathe;
  float body = exp(-dot(around, around) / (radius * radius));
  float core = exp(-dot(lean, lean) / 42.0);
  float halo = exp(-dot(around, around) / 380.0);
  float flash = exp(-uClick * 5.5);
  float ring = exp(-pow((length(around) - uClick * 72.0) / 6.0, 2.0)) * exp(-uClick * 2.6);
  return halo * (0.14 + 0.08 * breathe + near * 0.2)
    + body * (0.62 + 0.22 * breathe + near * 0.28 + flash * 0.7)
    + core * (0.9 + flash)
    + ring * 0.75;
}

void main() {
  vec2 mapped = gl_FragCoord.xy / uPixelRatio - uResolution * 0.5;
  vec2 around = mapped - uFocus;
  float seam = pieSeam(around);
  vec2 uv = pieWarp(around) / uFieldScale;
  vec2 noiseA = texture(uNoise, vUv * 0.85 + 0.08).rg * 2.0 - 1.0;
  uv += noiseA * uWarp;

  vec3 color = mist(uv);

  vec2 nrm = mapped / uResolution + 0.5;
  float vig = smoothstep(1.25, 0.28, length((nrm - 0.5) * vec2(1.15, 1.02)));
  color = mix(uBg, color, mix(0.8, 1.0, vig));

  float grain = frost(gl_FragCoord.xy);
  float spark = smoothstep(0.46, 0.96, grain);
  color = mix(color, vec3(1.0), seam * 0.82);
  color = mix(color, vec3(1.0), clamp(hubGlare(around), 0.0, 1.0));
  color = mix(color, vec3(1.0), spark * 0.42);
  color = clamp(color, 0.0, 1.0);
  fragColor = vec4(color, 1.0);
}
