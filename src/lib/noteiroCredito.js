import { creditosParaValorEmReais } from './creditosConcedidos';
import { eventMatchesTecla } from './keyboard';

/** Máximo entre um pulso e o próximo para formar uma única inserção (noteiro). */
export const NOTEIRO_PULSE_GAP_MS = 1200;

/** Inserção lenta isolada: 1 pulso = R$ 1 = 1 crédito (sem bônus de faixa). */
export const NOTEIRO_CREDITO_PULSO_LENTO = 1;

export function resolveNoteiroTecla(teclas = []) {
  const item = teclas.find((row) => String(row?.acao || '').toLowerCase() === 'noteiro');
  return item?.tecla || 'Z';
}

/**
 * @param {number} pulsos
 * @param {Map<number, number>} tabelaPorValor
 */
export function creditosNoteiroFechamento(pulsos, tabelaPorValor) {
  const valorReais = Math.max(0, Math.round(Number(pulsos) || 0));
  if (valorReais <= 0) {
    return { valorReais: 0, credits: 0 };
  }
  if (valorReais === 1) {
    return { valorReais: 1, credits: NOTEIRO_CREDITO_PULSO_LENTO };
  }
  const credits = creditosParaValorEmReais(valorReais, tabelaPorValor);
  return { valorReais, credits: credits > 0 ? credits : 0 };
}

export function noteiroEventMatches(event, teclas = []) {
  if (event.repeat) return false;
  const tag = event.target?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea') return false;
  return eventMatchesTecla(event, resolveNoteiroTecla(teclas));
}