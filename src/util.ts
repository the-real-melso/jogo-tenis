import type { Shot } from './swing';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const NAME: Record<Shot, string> = { forehand: 'FOREHAND', backhand: 'BACKHAND', overhead: 'POR CIMA', lob: 'LOB' };

/** Mouse e teclado, em vez de dedo. */
export const DESKTOP = matchMedia('(hover: hover) and (pointer: fine)').matches;

export function load(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
export function save(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* modo privado */ } }
export function median(a: number[]) { return a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null; }

/** Só mexe na página quando algo muda. */
export function setText(id: string, text: string, className?: string) {
  const el = $(id);
  if (el.textContent !== text) el.textContent = text;
  if (className !== undefined && el.className !== className) el.className = className;
}
export function showWarning(id: string, text: string | null) {
  if ($(id).hidden !== !text) $(id).hidden = !text;
  if (text) setText(id, text);
}
export async function copyFrom(button: HTMLElement, source: HTMLElement) {
  try {
    await navigator.clipboard.writeText(source.textContent!);
    button.textContent = 'Copiado';
  } catch {
    getSelection()!.selectAllChildren(source);
    button.textContent = 'Selecionado: copie o texto';
  }
}
