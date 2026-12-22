/** Jogar sem internet: o service worker guarda o jogo; a parte da câmera só depois do primeiro uso, para não gastar dados à toa. */
export const offline = {
  start(onChange: () => void) {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    onChange();
    navigator.serviceWorker.addEventListener('controllerchange', onChange);
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(onChange)
      .catch((e) => console.warn('Sem modo offline', e));
    // Pede ao navegador para não apagar o que foi guardado quando faltar espaço.
    void navigator.storage?.persist?.().catch(() => {});
  },
  /** 'all' = tudo; 'game' = só sem câmera; null = ainda não. */
  async ready(): Promise<'all' | 'game' | null> {
    try {
      if (!navigator.serviceWorker?.controller) return null;
      const has = async (path: string) => !!(await caches.match(new URL(path, document.baseURI).href));
      if (!(await has('index.html'))) return null;
      const camera = await Promise.all(['wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm', 'models/pose_landmarker_lite.task'].map(has));
      return camera.every(Boolean) ? 'all' : 'game';
    } catch { return null; }
  },
};
