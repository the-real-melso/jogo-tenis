// Lista o que foi publicado e grava dist/sw.js. O nome de cada cache muda só quando o conteúdo muda:
// uma versão nova do jogo não faz baixar de novo os arquivos grandes da câmera.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const all = readdirSync('dist', { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => `${f.parentPath}/${f.name}`.slice('dist/'.length)).filter((f) => f !== 'sw.js' && !f.endsWith('.woff')).sort();
const isCamera = (f) => /^(wasm|models)\//.test(f);
const name = (kind, files) => {
  const h = createHash('sha256');
  for (const f of files) h.update(f).update(readFileSync(`dist/${f}`));
  return `tenis-${kind}-${h.digest('hex').slice(0, 12)}`;
};
const base = all.filter((f) => !isCamera(f)), camera = all.filter(isCamera);
let sw = readFileSync('scripts/sw.js', 'utf8');
for (const [k, v] of [['__BASE__', name('jogo', base)], ['__CAMERA__', name('camera', camera)], ['__FILES__', JSON.stringify(base)], ['__CAMERA_FILES__', JSON.stringify(camera)]])
  sw = sw.replace(k, () => v);
writeFileSync('dist/sw.js', sw);
console.log(`sw.js: ${base.length} arquivos do jogo, ${camera.length} da câmera`);
