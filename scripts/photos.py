"""Baixa os materiais do Poly Haven (CC0) e grava public/photos + src/game/photos.json.
Só precisa rodar de novo para trocar algum material: python3 scripts/photos.py PASTA_DE_RASCUNHO
Cada material vira duas imagens: cor (webp) e relevo (jpg: R,G = normal, B = aspereza, já com a sombra das frestas na cor)."""
import json, pathlib, subprocess, sys
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HOST = 'https://dl.polyhaven.org/file/ph-assets'
RAW, OUT = pathlib.Path(sys.argv[1]), pathlib.Path('public/photos')
OUT.mkdir(parents=True, exist_ok=True)
# nome no jogo: (nome no site, lado em pixels, metros por repetição)
SETS = {
    'cobble': ('cobblestone_05', 1024, 2.4), 'paint': ('painted_concrete', 1024, 3.4), 'leaves': ('forest_leaves_03', 1024, 2.3),
    'bark': ('bark_willow_02', 512, 1.5), 'wall': ('castle_wall_slates', 512, 3.4), 'roof': ('roof_slates_02', 512, 3.0),
    'rock': ('mossy_rock', 512, 1.6), 'wood': ('wood_planks_dirt', 512, 1.2),
    'burlap': ('hessian_230', 512, 0.2), 'wool': ('poly_wool_herringbone', 512, 0.16), 'knit': ('knitted_fleece', 512, 0.12),
}
def get(path):
    f = RAW / path.split('/')[-1].replace('%20', '_')
    if not f.exists() or not f.stat().st_size:
        subprocess.run(['curl', '-sfL', '-A', 'asset-fetch/1.0', '--retry', '3', '-m', '180', '-o', str(f), f'{HOST}/{path}'], check=True)
    return f
def grey(f, n): return np.asarray(Image.open(f).convert('L').resize((n, n), Image.LANCZOS), float) / 255
def pack(name, color, normal, rough, ao):
    lin = ((color / 255) ** 2.2) * (0.35 + 0.65 * ao[..., None])
    Image.fromarray((lin ** (1 / 2.2) * 255).round().astype('uint8')).save(OUT / f'{name}.webp', quality=80, method=6)
    n = np.dstack([normal[..., 0], normal[..., 1], rough * 255]).round().clip(0, 255).astype('uint8')
    Image.fromarray(n).save(OUT / f'{name}-n.jpg', quality=80, subsampling=0, optimize=True)
    return [round(float(v), 4) for v in lin.reshape(-1, 3).mean(0)]
info = {}
for name, (src, n, size) in SETS.items():
    t = lambda k: get(f'Textures/jpg/1k/{src}/{src}_{k}_1k.jpg')
    img = lambda k: np.asarray(Image.open(t(k)).convert('RGB').resize((n, n), Image.LANCZOS), float)
    try: ao = grey(t('ao'), n)
    except subprocess.CalledProcessError: ao = np.ones((n, n))
    info[name] = {'size': size, 'mean': pack(name, img('diff'), img('nor_gl'), grey(t('rough'), n), ao)}

# Nuvens: só a claridade, com o horizonte embaixo.
sky = Image.open(get('HDRIs/extra/Tonemapped%20JPG/overcast_soil_puresky.jpg')).convert('L')
w, h = sky.size
sky.crop((0, int(h * 0.1), w, h // 2)).resize((2048, 410), Image.LANCZOS).save(OUT / 'clouds.webp', quality=82, method=6)

# Estátua: glTF → malha simples (scripts/statue.mjs) + texturas pequenas.
S = 'Models/gltf/1k/gothic_statue/gothic_statue_1k.gltf'
get(S); get('Models/gltf/8k/gothic_statue/gothic_statue.bin')
j = lambda k: get(f'Models/jpg/1k/gothic_statue/gothic_statue_{k}_1k.jpg')
arm = np.asarray(Image.open(j('arm')).convert('RGB').resize((512, 512), Image.LANCZOS), float) / 255
big = lambda k: np.asarray(Image.open(j(k)).convert('RGB').resize((512, 512), Image.LANCZOS), float)
info['statue'] = {'size': 1, 'mean': pack('statue', big('diff'), big('nor_gl'), arm[..., 1], arm[..., 0])}
json.dump(info, open('src/game/photos.json', 'w'), indent=1)
