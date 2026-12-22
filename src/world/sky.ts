import * as THREE from 'three';

/** Toward the sun: over the player's right shoulder, so it falls across the face of the puzzle. */
export const SUN = new THREE.Vector3(0.62, 0.78, 0.72).normalize();
/** What distance fades to; the horizon is this color too. */
export const HAZE = new THREE.Color(0xc6dde0);

const COMMON = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
`;

/** A trade-wind afternoon: painted once into a texture at the start, so the clouds cost the headset nothing after that. */
export function makeSky(renderer: THREE.WebGLRenderer) {
  const target = new THREE.WebGLRenderTarget(2048, 1024, { depthBuffer: false });
  target.texture.wrapS = THREE.RepeatWrapping;
  const bake = new THREE.ShaderMaterial({
    uniforms: { sun: { value: SUN }, haze: { value: HAZE.clone().convertLinearToSRGB() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform vec3 sun, haze; ${COMMON}
      float cover(vec2 p) { return smoothstep(0.5, 0.72, fbm(p) * 0.72 + 0.34 * fbm(p * 0.31 + 7.0)); }
      void main() {
        float a = (vUv.x - 0.5) * 6.2831853, e = (vUv.y - 0.5) * 3.14159265;
        vec3 d = vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e));
        float up = max(d.y, 0.0);
        vec3 c = mix(haze, vec3(0.42, 0.70, 0.86), smoothstep(0.0, 0.22, up));
        c = mix(c, vec3(0.16, 0.44, 0.74), smoothstep(0.15, 0.95, up));
        float s = max(dot(d, sun), 0.0);
        c += vec3(1.0, 0.82, 0.55) * (0.22 * pow(s, 8.0) + 0.5 * pow(s, 90.0));
        vec2 p = d.xz / (up + 0.16) * 1.15 + 3.0;
        float k = cover(p) * smoothstep(0.015, 0.16, up);
        float lit = clamp(cover(p) - cover(p + sun.xz * 0.16) * 0.75 + 0.45, 0.0, 1.0);
        vec3 cloud = mix(vec3(0.66, 0.74, 0.82), vec3(1.0, 0.97, 0.91), lit);
        cloud = mix(haze, cloud, smoothstep(0.0, 0.3, up));
        c = mix(c, cloud, k * 0.92);
        // High thin streaks.
        c = mix(c, vec3(0.97), 0.28 * smoothstep(0.55, 0.85, fbm(d.xz / (up + 0.35) * vec2(1.1, 5.0) + 20.0)) * smoothstep(0.2, 0.6, up));
        c = mix(c, vec3(1.0, 0.98, 0.9), smoothstep(0.9993, 0.9997, s));
        gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bake);
  quad.frustumCulled = false;
  renderer.setRenderTarget(target);
  renderer.render(new THREE.Scene().add(quad), new THREE.Camera());
  renderer.setRenderTarget(null);
  bake.dispose();

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(900, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: target.texture } },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      // Direction per pixel, not the sphere's own uv, so there's no pinch or seam at the poles.
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec3 vDir; uniform sampler2D map;
        void main() {
          vec3 d = normalize(vDir);
          vec2 uv = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5);
          gl_FragColor = vec4(textureLod(map, uv, 0.0).rgb, 1.0);
        }`,
    }),
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  return dome;
}
