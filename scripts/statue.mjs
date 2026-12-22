// Simplifica a estátua do Poly Haven (CC0) para public/photos/statue.bin.
// Uso: node scripts/statue.mjs PASTA_COM_GLTF_E_BIN  (precisa de `npm i --no-save meshoptimizer`)
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const dir = process.argv[2], g = JSON.parse(readFileSync(`${dir}/gothic_statue_1k.gltf`)), bin = readFileSync(`${dir}/gothic_statue.bin`);
const read = (i) => {
  const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return new T(bin.buffer.slice(at, at + n * T.BYTES_PER_ELEMENT));
};
const prim = g.meshes[0].primitives[0], pos = read(prim.attributes.POSITION), nor = read(prim.attributes.NORMAL), uv = read(prim.attributes.TEXCOORD_0);
const [small, error] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(read(prim.indices)), pos, 3, nor, 3, [0.4, 0.4, 0.4], null, 24000, 0.02);
const [map, count] = MeshoptSimplifier.compactMesh(small);
let lo = Infinity, hi = -Infinity;
for (const v of pos) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
const P = new Uint16Array(count * 3), U = new Uint16Array(count * 2), N = new Int8Array(count * 3);
for (let i = 0; i < map.length; i++) {
  const o = map[i];
  if (o === 0xffffffff) continue;
  for (let k = 0; k < 3; k++) { P[o * 3 + k] = Math.round(((pos[i * 3 + k] - lo) / (hi - lo)) * 65535); N[o * 3 + k] = Math.round(nor[i * 3 + k] * 127); }
  for (let k = 0; k < 2; k++) U[o * 2 + k] = Math.round((uv[i * 2 + k] - Math.floor(uv[i * 2 + k])) * 65535);
}
// Cabeçalho: vértices, índices, mínimo e tamanho; depois posição, uv, índices e normal.
const head = Buffer.alloc(16);
head.writeUInt32LE(count, 0); head.writeUInt32LE(small.length, 4); head.writeFloatLE(lo, 8); head.writeFloatLE(hi - lo, 12);
writeFileSync('public/photos/statue.bin', Buffer.concat([head, P, U, Uint16Array.from(small), N].map((x) => Buffer.from(x.buffer, x.byteOffset, x.byteLength))));
console.log({ vertices: count, triangulos: small.length / 3, error, lo, hi });
