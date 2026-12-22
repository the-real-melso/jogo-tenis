export type Hand = 'right' | 'left';
export interface Point { x: number; y: number; visibility?: number }
/** Pulso em relação ao centro dos ombros, medido em troncos. u > 0 = lado da mão dominante; v > 0 = abaixo dos ombros. */
export interface ArmSample { t: number; u: number; v: number }

export const NOSE = 0, L_SHOULDER = 11, R_SHOULDER = 12, L_WRIST = 15, R_WRIST = 16, L_HIP = 23, R_HIP = 24;
const MIN_VISIBILITY = 0.5;
/** Largura dos ombros → tronco, para quando o quadril não aparece. */
const SHOULDER_TO_TORSO = 1.4;

const seen = (p: Point) => (p.visibility ?? 1) >= MIN_VISIBILITY;
const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Converte os pontos da imagem (não espelhada) em posição do braço, independente da distância até a câmera. */
export class BodyTracker {
  private torso = 0;
  constructor(private hand: Hand) {}

  sample(p: Point[], aspect: number, t: number): ArmSample | null {
    const [ls, rs, lh, rh] = [p[L_SHOULDER], p[R_SHOULDER], p[L_HIP], p[R_HIP]];
    if (!seen(ls) || !seen(rs)) return null;
    const s = mid(ls, rs), h = mid(lh, rh);
    const hipsOk = seen(lh) && seen(rh) && h.y < 1;
    // Sem quadril, a última medida boa vale mais que os ombros, que encolhem quando o corpo gira.
    const measured = hipsOk
      ? Math.hypot((s.x - h.x) * aspect, s.y - h.y)
      : this.torso || Math.hypot((ls.x - rs.x) * aspect, ls.y - rs.y) * SHOULDER_TO_TORSO;
    if (measured < 0.03) return null;
    this.torso = this.torso ? this.torso * 0.9 + measured * 0.1 : measured;

    // Imagem não espelhada: a direita da pessoa tem x menor.
    const side = this.hand === 'right' ? -1 : 1;
    const w = p[this.hand === 'right' ? R_WRIST : L_WRIST];
    return { t, u: (side * (w.x - s.x) * aspect) / this.torso, v: (w.y - s.y) / this.torso };
  }
}

/** Aviso de enquadramento (cabeça ao quadril), ou null se está bom. */
export function framing(p: Point[] | null): string | null {
  if (!p) return 'Não estou vendo você. Fique de frente para a câmera.';
  const [ls, rs, nose] = [p[L_SHOULDER], p[R_SHOULDER], p[NOSE]];
  const hip = mid(p[L_HIP], p[R_HIP]);
  if (Math.min(ls.x, rs.x) < 0.02 || Math.max(ls.x, rs.x) > 0.98) return 'Volte para o centro da imagem.';
  if (nose.y < 0) return 'Sua cabeça saiu do quadro. Afaste-se ou incline o celular.';
  if (hip.y > 1) return 'Afaste-se um pouco: o quadril precisa aparecer.';
  if (!seen(ls) || !seen(rs)) return 'Não estou vendo bem seus ombros. Melhore a luz.';
  if (hip.y - mid(ls, rs).y < 0.13) return 'Chegue mais perto da câmera.';
  return null;
}
