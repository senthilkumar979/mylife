export const FISH_FRAG = `
precision highp float;
varying vec2 vUv;
uniform float uVariant;
uniform float uLight;
uniform float uPhase;
uniform vec3 uBody;
uniform vec3 uPatch;
uniform vec3 uFin;

float blotch(vec2 p, vec2 c, vec2 r) {
  vec2 d = (p - c) / r;
  return smoothstep(1.0, 0.35, dot(d, d));
}

void main() {
  vec2 uv = vUv;
  float across = abs(uv.y - 0.5) * 2.0;
  float bodyMask = smoothstep(1.0, 0.82, across);
  float fin = 0.0;
  if (uv.x < 0.18) {
    float tail = smoothstep(0.18, 0.0, uv.x);
    float lobe = smoothstep(0.95, 0.35, abs(uv.y - 0.5) * 2.0 / max(0.18, tail));
    fin = tail * lobe;
  }
  float alpha = max(bodyMask, fin * 0.78);
  if (alpha < 0.03) discard;

  float cylinder = sqrt(max(0.0, 1.0 - across * across));
  vec3 color = mix(uBody * 0.58, uBody * 1.05, cylinder);
  float pattern = blotch(uv, vec2(0.62, 0.47), vec2(0.15, 0.2));
  pattern += blotch(uv, vec2(0.4, 0.55), vec2(0.11, 0.15));
  if (uVariant > 1.5 && uVariant < 2.5) pattern += blotch(uv, vec2(0.5, 0.42), vec2(0.18, 0.16));
  color = mix(color, uPatch, clamp(pattern, 0.0, 1.0) * bodyMask);
  color = mix(uFin, color, max(bodyMask, 0.15));
  color *= 0.62 + cylinder * 0.48;
  color *= 0.78 + uLight * 0.28;

  float eye = smoothstep(0.03, 0.01, distance(uv, vec2(0.88, 0.47)));
  color = mix(color, vec3(0.04, 0.04, 0.035), eye * bodyMask);
  float spec = smoothstep(0.5, 0.0, across) * smoothstep(0.25, 0.85, uv.x) * 0.16;
  color += vec3(spec) * (0.35 + uLight);
  gl_FragColor = vec4(color, alpha);
}
`;
