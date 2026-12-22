import * as THREE from 'three';
import info from './photos.json';

/** Materiais fotografados (Poly Haven, CC0), só do modo Alta. Sem eles o jogo usa os materiais calculados. */
export type Photo = keyof typeof info;
interface Kit { tex: Record<Photo, { map: THREE.Texture; relief: THREE.Texture }>; clouds: THREE.Texture; statue: THREE.BufferGeometry }

let kit: Kit | null = null;
let loading: Promise<boolean> | null = null;
export const photos = () => kit;
export const photoInfo = (name: Photo) => info[name];
export const PHOTO_FILES = [...Object.keys(info).flatMap((n) => [`${n}.webp`, `${n}-n.jpg`]), 'clouds.webp', 'statue.bin'];

/** Baixa tudo uma vez. Devolve false se algo falhar: a partida segue sem as fotos e a próxima tenta de novo. */
export function loadPhotos(onProgress: (text: string) => void): Promise<boolean> {
  if (kit) return Promise.resolve(true);
  loading ??= load(onProgress).then((k) => { kit = k; return true; }, (e) => { console.warn('Sem os materiais fotografados', e); return false; }).finally(() => (loading = null));
  return loading;
}

async function load(onProgress: (text: string) => void): Promise<Kit> {
  let done = 0;
  const url = (f: string) => new URL(`photos/${f}`, document.baseURI).href;
  const step = <T>(v: T) => { onProgress(`Baixando o visual… ${Math.round((++done / PHOTO_FILES.length) * 100)}%`); return v; };
  const image = async (f: string, color: boolean) => {
    const img = new Image();
    img.src = url(f);
    await img.decode();
    const t = new THREE.Texture(img);
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return step(t);
  };
  const names = Object.keys(info) as Photo[];
  const [clouds, statue, ...pairs] = await Promise.all([
    image('clouds.webp', false),
    fetch(url('statue.bin')).then((r) => { if (!r.ok) throw new Error(`statue.bin ${r.status}`); return r.arrayBuffer(); }).then((b) => step(parseStatue(b))),
    ...names.map(async (n) => { const [map, relief] = await Promise.all([image(`${n}.webp`, true), image(`${n}-n.jpg`, false)]); return [n, { map, relief }] as const; }),
  ]);
  clouds.wrapT = THREE.ClampToEdgeWrapping;
  return { clouds, statue, tex: Object.fromEntries(pairs) as Kit['tex'] };
}

function parseStatue(b: ArrayBuffer) {
  const [n, m] = new Uint32Array(b, 0, 2), [lo, size] = new Float32Array(b, 8, 2);
  const P = new Uint16Array(b, 16, n * 3), U = new Uint16Array(b, 16 + n * 6, n * 2), I = new Uint16Array(b, 16 + n * 10, m), N = new Int8Array(b, 16 + n * 10 + m * 2, n * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, (v) => lo + (v / 65535) * size), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N, (v) => v / 127), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(U, (v) => v / 65535), 2));
  g.setIndex(new THREE.BufferAttribute(I.slice(), 1));
  g.computeBoundingBox();
  g.translate(0, -g.boundingBox!.min.y, 0);
  return g;
}

/** Tira as imagens da placa de vídeo quando a partida acaba; continuam guardadas para a próxima. */
export function releasePhotos() {
  if (!kit) return;
  for (const { map, relief } of Object.values(kit.tex)) { map.dispose(); relief.dispose(); }
  kit.clouds.dispose();
}
