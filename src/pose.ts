import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Point } from './body';

const url = (path: string) => new URL(path, document.baseURI).href;

/** Detecção de pose no aparelho: tenta a GPU e cai para a CPU se ela falhar. */
export class PoseEngine {
  private landmarker: PoseLandmarker | null = null;
  delegate: 'GPU' | 'CPU' = 'GPU';
  private restarting = false;

  async load() {
    // ?cpu no endereço: saída para celulares cuja GPU se comporta mal.
    if (new URLSearchParams(location.search).has('cpu')) return this.create('CPU');
    try {
      await this.create('GPU');
    } catch (e) {
      console.warn('GPU indisponível, usando CPU', e);
      await this.create('CPU');
    }
  }

  private async create(delegate: 'GPU' | 'CPU') {
    this.landmarker?.close();
    this.landmarker = null;
    const files = await FilesetResolver.forVisionTasks(url('wasm'));
    this.landmarker = await PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: url('models/pose_landmarker_lite.task'), delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
    });
    this.delegate = delegate;
  }

  /** Pontos do corpo, null se ninguém foi visto, undefined se o motor não está pronto. */
  detect(video: HTMLVideoElement, now: number, onFatal: (e: unknown) => void): Point[] | null | undefined {
    if (!this.landmarker || this.restarting) return undefined;
    try {
      return this.landmarker.detectForVideo(video, now).landmarks[0] ?? null;
    } catch (e) {
      if (this.delegate === 'CPU') {
        this.landmarker = null;
        onFatal(e);
        return undefined;
      }
      console.warn('Falha na GPU, trocando para CPU', e);
      this.restarting = true;
      this.create('CPU').catch(onFatal).finally(() => (this.restarting = false));
      return undefined;
    }
  }
}
