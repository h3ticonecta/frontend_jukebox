import { creditosParaValorEmReais, resolveCreditosConcedidos } from './creditosConcedidos';
import { eventMatchesTecla } from './keyboard';

/** Máximo entre um pulso e o próximo para formar uma única inserção (noteiro). */
export const NOTEIRO_PULSE_GAP_MS = 1200;

export function resolveNoteiroTecla(teclas = []) {
  const item = teclas.find((row) => String(row?.acao || '').toLowerCase() === 'noteiro');
  return item?.tecla || 'Z';
}

/**
 * Prévia local pela tabela Django (Pagamentos → créditos).
 * @param {number} pulsos — quantidade de pulsos = R$ inseridos
 * @param {Map<number, number>} tabelaPorValor
 */
export function creditosNoteiroFechamento(pulsos, tabelaPorValor) {
  const valorReais = Math.max(0, Math.round(Number(pulsos) || 0));
  if (valorReais <= 0) {
    return { valorReais: 0, credits: 0 };
  }
  const credits = creditosParaValorEmReais(valorReais, tabelaPorValor);
  return { valorReais, credits: credits > 0 ? credits : 0 };
}

/** Créditos finais: resposta do POST /creditos/ (Django) com fallback na tabela carregada. */
export function creditosNoteiroAposRegistro(data, valorReais, tabelaPorValor) {
  return resolveCreditosConcedidos(data, {
    valorReais,
    tabelaPorValor,
    fallback: data?.quantidade_creditos,
  });
}

export function noteiroEventMatches(event, teclas = []) {
  if (event.repeat) return false;
  const tag = event.target?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea') return false;
  return eventMatchesTecla(event, resolveNoteiroTecla(teclas));
}