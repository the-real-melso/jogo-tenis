import * as THREE from 'three';
import { BALL_GREEN } from './art';

/** Faíscas da raquetada e poeira do quique, num conjunto fixo reaproveitado. */
export class Sparks {
  readonly mesh: THREE.InstancedMesh;
  private bits = Array.from({ length: 48 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, size: 0 }));
  private next = 0;
  private dummy = new THREE.Object3D();
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.bits.length);
    this.mesh.frustumCulled = false;
    const c = new THREE.Color(0xffffff);
    this.bits.forEach((_, i) => this.mesh.setColorAt(i, c));
  }
  burst(at: { x: number; y: number; z: number }, n: number, hot: boolean) {
    const c = new THREE.Color(hot ? BALL_GREEN : 0x8d8078).multiplyScalar(hot ? 1.5 : 0.7);
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.next];
      const a = Math.random() * 6.3, s = hot ? 2 + Math.random() * 3 : 0.6 + Math.random() * 1.3;
      b.p.set(at.x, Math.max(0.05, at.y), at.z);
      b.v.set(Math.cos(a) * s, hot ? Math.sin(a) * s + 1 : 0.8 + Math.random() * 1.2, hot ? (Math.random() - 0.5) * 2 : Math.sin(a) * s);
      b.life = 1;
      b.size = (hot ? 0.035 : 0.03) * (0.6 + Math.random() * 0.8);
      this.mesh.setColorAt(this.next, c);
      this.next = (this.next + 1) % this.bits.length;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number) {
    this.bits.forEach((b, i) => {
      b.life = Math.max(0, b.life - dt * 2.4);
      b.v.y -= 7 * dt;
      b.p.addScaledVector(b.v, dt);
      this.dummy.position.copy(b.p);
      this.dummy.scale.setScalar(b.life * b.size);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
