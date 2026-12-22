import { FOE_IDS, LEVEL_IDS, RIVALS, type FoeId, type LevelId } from './game/rivals';
import { PLAN } from './game/training';
import { parseRecords, rowKey, type Way } from './records';
import { $, load, save } from './util';

const LEVEL: Record<LevelId, string> = { easy: 'Fácil', medium: 'Médio', hard: 'Difícil' };
export const readRecords = () => parseRecords(load('records'));

/** Janela de recordes, montada na hora de abrir. */
export function showRecords() {
  const r = readRecords(), box = $('recordsBody');
  const line = (tag: string, text: string, parent: HTMLElement = box) => { const e = document.createElement(tag); e.textContent = text; parent.append(e); return e; };
  box.replaceChildren();
  line('p', r.rally ? `Troca mais longa: ${r.rally} golpes. Maior sequência de vitórias: ${r.streak}.` : 'Jogue uma partida até o fim para marcar o primeiro recorde.');
  for (const [way, title] of [['camera', 'Com a câmera'], ['dedo', 'Sem câmera']] as [Way, string][]) {
    const cell = (foe: FoeId, level: LevelId) => {
      if (foe === 'machine') { const t = r.targets[`${level}-${way}`]; return t === undefined ? '–' : `${t} de ${PLAN.length} alvos`; }
      const row = r.rows[rowKey(foe, level, way)];
      return row ? `${row.wins} de ${row.games}${row.best ? ` (${row.best.join(' a ')})` : ''}` : '–';
    };
    const rows = FOE_IDS.map((foe) => [foe === 'machine' ? 'Treino' : RIVALS[foe].name, ...LEVEL_IDS.map((l) => cell(foe, l))]);
    if (rows.every((c) => c.slice(1).every((t) => t === '–'))) continue;
    const table = line('table', '');
    line('caption', `${title}: vitórias e melhor placar`, table);
    for (const [i, cells] of [['', ...LEVEL_IDS.map((l) => LEVEL[l])], ...rows].entries()) {
      const tr = line('tr', '', table);
      cells.forEach((t, k) => { const e = line(i && k ? 'td' : 'th', t, tr); if (!(i && k)) e.setAttribute('scope', i ? 'row' : 'col'); });
    }
  }
  const erase = $('recordsErase');
  let sure = false;
  erase.hidden = !Object.keys(r.rows).length && !Object.keys(r.targets).length;
  erase.textContent = 'Apagar recordes';
  erase.onclick = () => {
    if (!sure) { sure = true; erase.textContent = 'Toque de novo para apagar tudo'; return; }
    save('records', '');
    showRecords();
  };
  if (!$<HTMLDialogElement>('records').open) $<HTMLDialogElement>('records').showModal();
}
