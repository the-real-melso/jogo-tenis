import * as THREE from 'three';
import { MOON, NOISE } from './art';
import { photos } from './photos';
import type { Mood } from './places';

const m = `vec3(${MOON.toArray().map((v) => v.toFixed(4)).join(',')})`;
/** Crepúsculo com nuvens acesas por trás; alfa = quanto a nuvem cobre. */
const SKY = `${NOISE}
vec4 sky(vec3 d){
  float h = max(d.y, 0.0), k = max(dot(d, ${m}), 0.0);
  vec3 c = mix(vec3(0.30, 0.21, 0.33), vec3(0.018, 0.030, 0.095), pow(min(h * 1.9, 1.0), 0.6));
  float near = pow(k, 10.0), tight = pow(k, 90.0);
  c += vec3(0.95, 0.42, 0.20) * near * 0.55 * exp(-h * 3.0) + vec3(1.0, 0.66, 0.38) * tight * 0.7;
  vec3 q = vec3(d.xz / (h + 0.16), 0.0) * 1.15;
  q.x += fbm(q * 0.7) * 1.4;
  float n = fbm(vec3(q.x * 0.8, q.y * 1.9, 3.0));
  float cover = smoothstep(0.42, 0.70, n) * smoothstep(-0.01, 0.07, d.y);
  float thin = 1.0 - smoothstep(0.42, 0.66, n);
  vec3 cloud = mix(vec3(0.045, 0.040, 0.085), vec3(0.24, 0.16, 0.25), exp(-h * 5.0));
  cloud += vec3(1.0, 0.55, 0.30) * (near * 0.55 + tight * 1.2) * (0.25 + thin * 1.5);
  c = mix(c, cloud, cover * 0.88);
  if (d.y < 0.0) c = mix(c, vec3(0.035, 0.028, 0.05), smoothstep(0.0, -0.12, d.y));
  return vec4(c * vec3(0.40, 0.43, 0.52), cover);
}`;

/** O mesmo céu com nuvens de verdade: a foto dá a forma, a lua e a hora dão a cor. */
const PHOTO_SKY = `uniform sampler2D clouds;
vec4 sky(vec3 d){
  float h = max(d.y, 0.0), k = max(dot(d, ${m}), 0.0), e = asin(clamp(d.y, 0.0, 1.0));
  float n = texture2D(clouds, vec2(atan(d.x, -d.z) / 6.28318 + 0.30, clamp(e / 1.2566, 0.004, 0.996))).r;
  float near = pow(k, 7.0), tight = pow(k, 60.0);
  vec3 dark = mix(vec3(0.105, 0.075, 0.150), vec3(0.016, 0.022, 0.062), pow(min(h * 1.6, 1.0), 0.6));
  vec3 light = mix(vec3(0.62, 0.42, 0.52), vec3(0.16, 0.19, 0.36), min(h * 1.5, 1.0));
  float t = smoothstep(0.16, 0.82, n);
  vec3 c = mix(dark, light, t * t);
  c += vec3(1.0, 0.50, 0.24) * near * (0.10 + t * 0.85) * exp(-h * 1.6) + vec3(1.0, 0.70, 0.42) * tight * (0.25 + t);
  if (d.y < 0.0) c = mix(c, vec3(0.035, 0.028, 0.05), smoothstep(0.0, -0.12, d.y));
  return vec4(c * vec3(0.40, 0.43, 0.52), smoothstep(0.55, 0.25, n) * 0.9);
}`;

const FULL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Pedaço do céu que a câmera enxerga: azimute e elevação, em radianos. */
const VIEW = { az: 1.45, low: -0.08, high: 1.05 };

function bake(renderer: THREE.WebGLRenderer, w: number, h: number, type: THREE.TextureDataType, real: boolean, mood: Mood, body: string) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false });
  const kit = real ? photos() : null;
  const mat = new THREE.ShaderMaterial({ uniforms: kit ? { clouds: { value: kit.clouds } } : {}, vertexShader: FULL, fragmentShader: `varying vec2 vUv;\n${kit ? PHOTO_SKY : SKY}\nvec4 tinted(vec3 d){ vec4 s = sky(d); vec3 c = s.rgb; ${mood.sky} return vec4(c, s.a); }\nvoid main(){ ${body} }`, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  renderer.setRenderTarget(rt);
  renderer.render(quad, new THREE.Camera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  mat.dispose();
  return rt;
}

/** Céu visível (mapa pronto + lua nítida) e a luz que ele joga na cena. */
export function makeSky(renderer: THREE.WebGLRenderer, real: boolean, mood: Mood) {
  const lunar = `vec3(${mood.moon.map((v) => v.toFixed(3)).join(', ')})`;
  const view = bake(renderer, 1536, 640, THREE.UnsignedByteType, real, mood, `
    float a = (vUv.x * 2.0 - 1.0) * ${VIEW.az.toFixed(3)}, e = mix(${VIEW.low.toFixed(3)}, ${VIEW.high.toFixed(3)}, vUv.y);
    vec4 s = tinted(vec3(sin(a) * cos(e), sin(e), -cos(a) * cos(e))); gl_FragColor = vec4(sqrt(s.rgb * 0.5), s.a);`);
  const pano = bake(renderer, 512, 256, THREE.HalfFloatType, real, mood, `
    float a = (vUv.x - 0.5) * 6.28318, e = (vUv.y - 0.5) * 3.14159;
    vec3 d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)); vec3 c = tinted(d).rgb;
    c += ${lunar} * smoothstep(0.990, 0.999, dot(d, ${m})) * 14.0; gl_FragColor = vec4(c, 1.0);`);
  pano.texture.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(pano.texture);
  pmrem.dispose();
  pano.dispose();

  const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 40, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { map: { value: view.texture } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform sampler2D map;\n${NOISE}
    void main(){
      vec3 d = normalize(vD);
      float a = atan(d.x, -d.z), e = asin(d.y);
      vec4 s = texture2D(map, clamp(vec2(a / ${VIEW.az.toFixed(3)} * 0.5 + 0.5, (e - ${VIEW.low.toFixed(3)}) / ${(VIEW.high - VIEW.low).toFixed(3)}), 0.001, 0.999));
      vec3 c = s.rgb * s.rgb * 2.0;
      vec3 M = ${m}, X = normalize(cross(vec3(0,1,0), M)), Y = cross(M, X);
      vec2 q = vec2(dot(d, X), dot(d, Y)) / 0.088;
      float r = length(q), disc = (1.0 - smoothstep(0.975, 1.0, r)) * step(0.0, dot(d, M));
      float sea = smoothstep(0.40, 0.62, fbm(vec3(q * 1.7, 4.0))), pits = fbm(vec3(q * 7.0, 9.0));
      vec3 moon = ${lunar} * (2.3 - sea * 1.2) * (0.72 + pits * 0.5) * sqrt(max(1.0 - r * r * 0.55, 0.0));
      c = mix(c, moon, disc * (1.0 - s.a * 0.6));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  return { dome, env: env.texture, dispose() { view.dispose(); env.dispose(); } };
}
