import * as THREE from 'three';
import { MOON } from './art';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (frag: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${frag}`, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

/** Tratamento de filme do modo Alta: brilho, raios da lua, contraste, cor, vinheta e grão. */
export class Post {
  private scene: THREE.WebGLRenderTarget;
  private small: THREE.WebGLRenderTarget[];
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private cam = new THREE.Camera();
  private bright = pass(`uniform sampler2D map; uniform vec2 px;
    void main(){ vec3 c = vec3(0.0);
      for (int i = 0; i < 4; i++) c += min(texture2D(map, vUv + px * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb, 6.0);
      c *= 0.25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.75, 1.5, l), 1.0); }`, { map: { value: null }, px: { value: new THREE.Vector2() } });
  private blur = pass(`uniform sampler2D map; uniform vec2 dir;
    void main(){ vec3 c = texture2D(map, vUv).rgb * 0.227;
      c += (texture2D(map, vUv + dir * 1.385).rgb + texture2D(map, vUv - dir * 1.385).rgb) * 0.316;
      c += (texture2D(map, vUv + dir * 3.231).rgb + texture2D(map, vUv - dir * 3.231).rgb) * 0.0703;
      gl_FragColor = vec4(c, 1.0); }`, { map: { value: null }, dir: { value: new THREE.Vector2() } });
  /** Sombra de contato: quanto cada ponto está cercado por vizinhos mais próximos da câmera. */
  private contact = pass(`uniform sampler2D depth; uniform vec2 lens, px; uniform float near, far;
    float z(vec2 u){ float d = texture2D(depth, u).r; return near * far / (far - d * (far - near)); }
    void main(){
      float d = z(vUv);
      if (d > 60.0) { gl_FragColor = vec4(1.0); return; }
      vec3 p = vec3((vUv * 2.0 - 1.0) * lens * d, -d);
      vec3 n = normalize(cross(dFdx(p), dFdy(p)));
      float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, sum = 0.0;
      float R = 0.55, reach = min(R / d / lens.y * 0.5, 0.12);
      for (int i = 0; i < 9; i++) {
        float k = (float(i) + 0.5) / 9.0, a = spin + float(i) * 2.4;
        vec2 u = vUv + vec2(cos(a), sin(a)) * vec2(px.x / px.y, 1.0) * reach * k;
        float e = z(u);
        vec3 v = vec3((u * 2.0 - 1.0) * lens * e, -e) - p;
        float l = length(v);
        sum += max(dot(v / max(l, 1e-4), n) - 0.12, 0.0) * smoothstep(R * 1.6, R * 0.4, l);
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - sum / 9.0 * 2.6, 0.0, 1.0)), 1.0);
    }`, { depth: { value: null }, lens: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, near: { value: 1 }, far: { value: 1 } });
  private final = pass(`uniform sampler2D map, ao, near, wide; uniform vec2 aoPx; uniform vec2 moon; uniform float time, rays;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){
      vec3 c = texture2D(map, vUv).rgb;
      float dark = 0.0;
      for (int i = 0; i < 4; i++) dark += texture2D(ao, vUv + aoPx * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).r * 0.25;
      c *= mix(mix(vec3(0.10, 0.09, 0.14), vec3(1.0), dark), vec3(1.0), smoothstep(0.9, 2.5, max(c.r, c.g))); // o que brilha não escurece
      vec2 step2 = (moon - vUv) / 14.0, uv2 = vUv; vec3 shaft = vec3(0.0); float w = 1.0;
      for (int i = 0; i < 14; i++) { uv2 += step2; shaft += texture2D(wide, uv2).rgb * w; w *= 0.93; }
      c += texture2D(near, vUv).rgb * 0.34 + texture2D(wide, vUv).rgb * 0.30 + shaft / 14.0 * vec3(1.0, 0.78, 0.6) * rays;
      c = aces(c * 1.05);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.10);
      c += (1.0 - l) * (1.0 - l) * vec3(-0.004, 0.002, 0.016) + l * vec3(0.012, 0.004, -0.012);
      vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * 0.75;
      c = pow(max(c, 0.0), vec3(1.0 / 2.2));
      c += (fract(sin(dot(gl_FragCoord.xy + time * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.022;
      gl_FragColor = vec4(c, 1.0);
    }`, { map: { value: null }, ao: { value: null }, aoPx: { value: new THREE.Vector2() }, near: { value: null }, wide: { value: null }, moon: { value: new THREE.Vector2() }, time: { value: 0 }, rays: { value: 0.6 } });

  constructor() {
    const half = { type: THREE.HalfFloatType } as const;
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...half, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.small = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false }));
    this.quad.frustumCulled = false;
  }

  resize(w: number, h: number) {
    this.scene.setSize(w, h);
    this.small.forEach((t, i) => { const k = [4, 4, 12, 12, 2][i]; t.setSize(Math.ceil(w / k), Math.ceil(h / k)); });
  }

  private draw(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    r.setRenderTarget(to);
    r.render(this.quad, this.cam);
  }
  private soften(r: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget, tmp: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget) {
    const u = this.blur.uniforms;
    u.map.value = from.texture;
    u.dir.value.set(1 / tmp.width, 0);
    this.draw(r, this.blur, tmp);
    u.map.value = tmp.texture;
    u.dir.value.set(0, 1 / tmp.height);
    this.draw(r, this.blur, to);
  }

  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number) {
    const [a, b, c, d, e] = this.small;
    r.setRenderTarget(this.scene);
    r.render(scene, camera);
    const k = this.contact.uniforms, tan = Math.tan((camera.fov * Math.PI) / 360);
    k.depth.value = this.scene.depthTexture;
    k.lens.value.set(tan * camera.aspect, tan);
    k.px.value.set(1 / e.width, 1 / e.height);
    k.near.value = camera.near;
    k.far.value = camera.far;
    this.draw(r, this.contact, e);
    this.bright.uniforms.map.value = this.scene.texture;
    this.bright.uniforms.px.value.set(1 / this.scene.width, 1 / this.scene.height);
    this.draw(r, this.bright, a);
    this.soften(r, a, b, a);
    this.soften(r, a, c, d);
    this.soften(r, d, c, d);
    const u = this.final.uniforms;
    const p = MOON.clone().multiplyScalar(100).add(camera.position).project(camera);
    u.moon.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
    u.map.value = this.scene.texture;
    u.ao.value = e.texture;
    u.aoPx.value.set(1 / e.width, 1 / e.height);
    u.near.value = a.texture;
    u.wide.value = d.texture;
    u.time.value = (u.time.value + dt) % 10;
    this.draw(r, this.final, null);
  }

  dispose() {
    this.scene.depthTexture?.dispose();
    [this.scene, ...this.small, this.contact, this.bright, this.blur, this.final, this.quad.geometry].forEach((x) => x.dispose());
  }
}
