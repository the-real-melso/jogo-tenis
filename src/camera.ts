export function cameraErrorMessage(name: string): string {
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'A câmera está sem permissão. Toque no ícone ao lado do endereço do site, permita a câmera e tente de novo. No iPhone, veja também Ajustes > Apps > Safari > Câmera.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Nenhuma câmera foi encontrada neste aparelho. Você ainda pode testar pelos botões ou pelas teclas F e B.';
    case 'NotReadableError':
    case 'AbortError':
      return 'A câmera está ocupada. Feche qualquer outro app que use a câmera e tente de novo.';
    case 'Unsupported':
      return 'Este navegador não libera a câmera. Abra o link direto no Safari ou no Chrome, não dentro de outro app como WhatsApp ou Instagram.';
    default:
      return `A câmera não abriu (${name}). Recarregue a página e tente de novo.`;
  }
}

export async function openCamera(video: HTMLVideoElement): Promise<MediaStreamTrack> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'Unsupported');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
  });
  video.srcObject = stream;
  await video.play();
  return stream.getVideoTracks()[0];
}

/** Chama `onFrame` a cada quadro novo; `captured` é a hora da captura, quando o navegador informa. */
export function eachFrame(video: HTMLVideoElement, onFrame: (now: number, captured: number | null) => void) {
  if ('requestVideoFrameCallback' in video) {
    const loop: VideoFrameRequestCallback = (now, meta) => {
      onFrame(now, meta.captureTime ?? null);
      video.requestVideoFrameCallback(loop);
    };
    video.requestVideoFrameCallback(loop);
    return;
  }
  const el = video as HTMLVideoElement;
  let last = -1;
  const loop = (now: number) => {
    if (el.currentTime !== last && el.readyState >= 2) {
      last = el.currentTime;
      onFrame(now, null);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
