import { GLSL_NOISE } from "@/lib/pond/gl/noise";

export const FLOOR_FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec2 uSize;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uStone;
uniform float uLight;
${GLSL_NOISE}
void main() {
  vec2 uv = vUv;
  float grit = fbm(uv * vec2(28.0, 16.0));
  float pebbles = smoothstep(0.62, 0.78, fbm(uv * vec2(46.0, 30.0)));
  vec3 floorColor = mix(uDeep, uMid, 0.28 + grit * 0.35);
  floorColor = mix(floorColor, uStone * 0.45, pebbles * 0.35);
  float caustic = pow(0.5 + 0.5 * sin((uv.x * 14.0 + fbm(uv * 5.0 + uTime * 0.08) * 2.0) + uTime * 0.35), 6.0);
  caustic += pow(0.5 + 0.5 * sin((uv.y * 11.0 - uTime * 0.28) + fbm(uv * 6.0) * 1.6), 7.0);
  floorColor += vec3(0.16, 0.22, 0.18) * caustic * (0.04 + uLight * 0.08);
  gl_FragColor = vec4(floorColor, 1.0);
}
`;

export const WATER_FRAG = `
precision highp float;
uniform sampler2D uScene;
uniform vec2 uSize;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uSky;
uniform vec3 uLightColor;
uniform float uLight;
uniform float uCloud;
uniform float uRain;
uniform vec2 uLightPos;
${GLSL_NOISE}

float waveHeight(vec2 uv) {
  float h = fbm(uv * 3.4 + vec2(uTime * 0.035, uTime * 0.02));
  h += fbm(uv * 7.5 - vec2(uTime * 0.05, -uTime * 0.03)) * 0.35;
  return h;
}

vec3 waveNormal(vec2 uv) {
  float e = 2.4 / uSize.y;
  float h = waveHeight(uv);
  float hx = waveHeight(uv + vec2(e, 0.0));
  float hy = waveHeight(uv + vec2(0.0, e));
  return normalize(vec3((h - hx) * 8.0, (h - hy) * 8.0, 1.0));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 normal = waveNormal(uv);
  vec2 refractUv = clamp(uv + normal.xy * 0.006, 0.001, 0.999);
  vec3 scene = texture2D(uScene, refractUv).rgb;
  float depth = 0.36 + (1.0 - uv.y) * 0.18;
  vec3 tint = mix(uMid, uDeep, depth);
  vec3 submerged = mix(scene, tint, 0.28);
  submerged *= 0.86 + uLight * 0.18;

  vec3 view = vec3(0.0, 0.0, 1.0);
  float fresnel = pow(1.0 - max(dot(normal, view), 0.0), 2.4);
  vec3 reflected = mix(uSky * 0.55, uSky, 0.45 + uLight * 0.3);
  vec3 color = mix(submerged, reflected, fresnel * (0.34 + uCloud * 0.12));

  vec3 lightDir = normalize(vec3(uLightPos - uv, 0.65));
  float spec = pow(max(dot(reflect(-lightDir, normal), view), 0.0), mix(90.0, 28.0, uCloud));
  color += uLightColor * spec * (0.18 + uLight * 0.55) * (1.0 - uCloud * 0.55);

  float streak = smoothstep(0.08, 0.0, abs(uv.x - uLightPos.x) + abs(normal.x) * 0.4);
  color += uLightColor * streak * 0.08 * uLight * (1.0 - uCloud);

  if (uRain > 0.5) {
    float rings = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      vec2 center = vec2(hash(vec2(fi, 2.1)), hash(vec2(fi, 7.7)));
      center = fract(center + vec2(uTime * 0.01, uTime * 0.03 * (0.4 + fi * 0.1)));
      float d = distance(uv, center);
      rings += smoothstep(0.02, 0.0, abs(d - fract(uTime * 0.4 + fi) * 0.08));
    }
    color += vec3(0.55, 0.62, 0.64) * rings * 0.08;
  }

  float grain = (hash(uv * uSize + uTime) - 0.5) * 0.02;
  gl_FragColor = vec4(color + grain, 1.0);
}
`;
