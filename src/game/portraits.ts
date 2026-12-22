import * as THREE from 'three';
import { disposeScene } from './art';
import { Figure } from './characters';
import { RIVAL_IDS, type RivalId } from './rivals';
import { lights } from './view';

/** Fotografa cada adversário para os cartões da tela inicial. */
export function portraits(): Record<RivalId, string> {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(240, 240, false);
  const out = {} as Record<RivalId, string>;
  for (const id of RIVAL_IDS) {
    const scene = new THREE.Scene();
    lights(scene);
    const f = new Figure(id, 1, 1);
    for (let i = 0; i < 60; i++) f.update({ x: 0, z: 0, vx: 0, vz: 0 }, 1 / 60, { ready: false, toss: true, ballX: 2, ballY: 1 });
    f.root.scale.setScalar(1);
    f.root.rotation.y = 0.12;
    scene.add(f.root);
    const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 20);
    camera.position.set(0.15, 1.95, 3.1);
    camera.lookAt(0.12, 1.82, 0);
    renderer.render(scene, camera);
    out[id] = renderer.domElement.toDataURL('image/png');
    disposeScene(scene);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
