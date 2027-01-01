import { GLSL_NOISE } from "@/lib/pond/gl/noise";

export const QUAD_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const FISH_VERT = `
attribute vec2 aPos;
attribute vec2 aUv;
uniform vec2 uSize;
varying vec2 vUv;
void main() {
  vUv = aUv;
  vec2 clip = vec2(aPos.x / uSize.x * 2.0 - 1.0, 1.0 - aPos.y / uSize.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
}
`;

export const BACKGROUND_FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec2 uSize;
uniform float uTime;
uniform vec3 uSkyTop;
uniform vec3 uSkyBottom;
uniform vec3 uBank;
uniform vec3 uBankDark;
uniform vec3 uPlant;
uniform float uLight;
uniform float uCloud;
uniform float uNight;
${GLSL_NOISE}
void main() {
  vec2 uv = vUv;
  vec3 sky = mix(uSkyTop, uSkyBottom, smoothstep(0.0, 0.42, uv.y));
  float clouds = fbm(vec2(uv.x * 3.4 + uTime * 0.012, uv.y * 2.2));
  sky = mix(sky, sky * 0.72 + vec3(0.18), clouds * uCloud * 0.55);
  vec2 moon = vec2(0.84, 0.14);
  float moonDist = distance(uv * vec2(uSize.x / uSize.y, 1.0), moon * vec2(uSize.x / uSize.y, 1.0));
  float orb = smoothstep(0.028, 0.0, moonDist);
  float glow = smoothstep(0.12, 0.0, moonDist) * 0.18;
  vec3 orbColor = mix(vec3(1.0, 0.86, 0.62), vec3(0.86, 0.9, 0.84), uNight);
  sky += orbColor * (orb * 0.95 + glow) * mix(1.0, 0.7, uCloud);

  float ridge = 0.27 + fbm(vec2(uv.x * 2.2, 1.4)) * 0.05 + fbm(vec2(uv.x * 8.5, 2.8)) * 0.02;
  float canopy = 0.325 + fbm(vec2(uv.x * 3.6 + 2.0, 4.1)) * 0.028;
  vec3 foliage = mix(uBankDark * 0.85, uPlant, 0.35 + fbm(uv * vec2(22.0, 14.0)) * 0.65);
  foliage *= 0.62 + 0.38 * fbm(uv * 36.0 + vec2(uTime * 0.01, 0.0));
  vec3 color = sky;
  float treeMask = smoothstep(ridge - 0.012, ridge + 0.01, uv.y);
  color = mix(color, foliage, treeMask);
  float understory = smoothstep(canopy - 0.01, canopy + 0.02, uv.y);
  color = mix(color, mix(foliage, uBankDark, 0.45), understory * 0.7);
  float bank = smoothstep(0.335, 0.37, uv.y);
  color = mix(color, mix(uBank, uBankDark, fbm(uv * vec2(16.0, 8.0))), bank);
  float grain = (hash(uv * uSize) - 0.5) * 0.025;
  gl_FragColor = vec4(color + grain, 1.0);
}
`;
