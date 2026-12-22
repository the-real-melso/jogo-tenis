import * as THREE from 'three';
import { merged, part, surface, taper, type Quality } from './art';
import type { Mood } from './characters';
import type { Runner } from './match';

/** A máquina de bolas do treino: um canhão de ferro com cabeça de abóbora, que cospe a bola pela boca. */
export class Machine {
  readonly root = new THREE.Group();
  mood: Mood = 'play';
  private head = new THREE.Group();
  private glow: THREE.MeshBasicMaterial;
  private kick = 0;
  private t = 0;

  constructor(q: Quality) {
    const iron = surface({ color: 0x242022, rough: 0.5, metal: 0.7, bump: 'fbm(p * 24.0) * 0.008', tint: 'float a = fbm(p * 8.0); c = mix(c, vec3(0.17, 0.065, 0.028), smoothstep(0.46, 0.66, a)); r += smoothstep(0.46, 0.66, a) * 0.4;' }, q);
    const wood = surface({ color: 0x4a2f1c, rough: 0.9, bump: 'fbm(vec3(p.x * 40.0, p.y * 8.0, p.z * 8.0)) * 0.01', tint: 'c *= 0.5 + fbm(p * 12.0);', photo: { name: 'wood', how: 'tri', size: 0.8, tint: 'c = ph * vec3(0.6, 0.5, 0.42) * (0.5 + fbm(p * 5.0));' } }, q);
    const skin = surface({ color: 0xb4541a, rough: 0.62, bump: 'fbm(p * 22.0) * 0.012', tint: 'c *= 0.55 + fbm(p * 7.0) * 0.9; c = mix(c, vec3(0.05, 0.04, 0.02), smoothstep(0.62, 0.75, fbm(p * 16.0)) * 0.7);' }, q);
    const pumpkin = new THREE.SphereGeometry(0.62, 60, 28), p = pumpkin.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i)), k = 0.93 + 0.07 * Math.abs(Math.cos(a * 5));
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.84 * (1 - 0.1 * Math.max(0, p.getY(i) / 0.62) ** 3), p.getZ(i) * k);
    }
    pumpkin.computeVertexNormals();
    this.glow = new THREE.MeshBasicMaterial({ color: 0xffa23a, fog: false });
    const eye = new THREE.Shape([[-0.13, -0.08], [0.13, -0.04], [0.02, 0.15]].map(([x, y]) => new THREE.Vector2(x, y)));
    const eyes = merged([-1, 1].map((s) => part(new THREE.ShapeGeometry(eye), [s * 0.23, 0.17, 0.585], [-0.26, s * 0.38, 0], [s, 1, 1])), this.glow, false);
    this.glow.side = THREE.DoubleSide;
    this.head.add(
      merged([part(pumpkin)], skin), eyes,
      merged([part(taper([[0, 0.45, 0], [0.03, 0.62, 0], [0.14, 0.72, 0.02]], 0.08, 0.04, 8, 8))], wood),
      merged([part(new THREE.CylinderGeometry(0.17, 0.2, 0.5, 24, 1, true), [0, -0.12, 0.66], [Math.PI / 2, 0, 0]), part(new THREE.TorusGeometry(0.18, 0.035, 10, 28), [0, -0.12, 0.91])], iron),
    );
    const bore = new THREE.Mesh(new THREE.CircleGeometry(0.165, 24), new THREE.MeshBasicMaterial({ color: 0x050304 }));
    bore.position.set(0, -0.12, 0.8);
    this.head.add(bore);
    this.head.position.y = 1.32;
    this.root.scale.setScalar(1.35);
    const wheels = [-1, 1].flatMap((s) => [
      part(new THREE.TorusGeometry(0.5, 0.05, 8, 32), [s * 0.62, 0.52, 0], [0, Math.PI / 2, 0]),
      part(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 12), [s * 0.62, 0.52, 0], [0, 0, Math.PI / 2]),
      ...[0, 1, 2, 3].map((i) => part(new THREE.CylinderGeometry(0.022, 0.022, 0.98, 6), [s * 0.62, 0.52, 0], [i * 0.785, 0, 0])),
    ]);
    this.root.add(this.head, merged([...wheels, part(new THREE.BoxGeometry(0.7, 0.14, 1.1), [0, 0.68, -0.1]), part(new THREE.BoxGeometry(0.16, 0.12, 1), [0, 0.38, -0.85], [-0.55, 0, 0])], wood), merged([part(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 10), [0, 0.52, 0], [0, 0, Math.PI / 2])], iron));
  }

  prepare(_side: number) {}
  swing() { this.kick = 1; }
  update(r: Runner, dt: number, o: { ballX: number }) {
    this.t += dt;
    this.kick = Math.max(0, this.kick - dt * 3);
    this.root.position.set(r.x, 0, r.z);
    this.head.position.z = -this.kick * 0.22;
    this.head.rotation.x = -this.kick * 0.25 + Math.sin(this.t * 1.7) * 0.02;
    this.head.rotation.y = Math.max(-0.3, Math.min(0.3, o.ballX * 0.06));
    this.glow.color.setHex(0xffa23a).multiplyScalar(1 + this.kick * 1.5 + Math.sin(this.t * 11) * 0.12);
  }
}
