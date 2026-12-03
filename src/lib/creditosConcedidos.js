/**
 * Quantidade de créditos concedidos — tabela Django (contrato 14) + respostas da API.
 * Vale para PIX, moeda e cédula. Sem conversão proporcional (ex.: R$ 5 × taxa da moeda).
 */

/** Valor típico de uma moeda física (R$ 1,00). */
export const MOEDA_VALOR_REAIS = 1;

/** Valores abaixo disso não aparecem como botão no modal PIX (só moeda/cédula). */
export const MIN_VALOR_PIX_MODAL = 5;

function valorOpcaoReais(op) {
  return Number(op?.valor_pix_numero ?? op?.valor);
}

function parsePositiveInt(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function mapTemValor(map, valorReais) {
  return lookupTabelaValor(map, valorReais) > 0;
}

/** Proporcional à menor faixa cadastrada — só para cadastrar R$ 1,00 no admin quando não existir. */
export function inferirCreditosMoeda(opcoes) {
  const rows = (opcoes || [])
    .map((op) => ({
      valor: valorOpcaoReais(op),
      creditos: Math.round(Number(op.quantidade_creditos) || 0),
    }))
    .filter((r) => r.valor > MOEDA_VALOR_REAIS && r.creditos > 0)
    .sort((a, b) => a.valor - b.valor);
  const base = rows[0];
  if (!base) return 1;
  return Math.max(1, Math.round((base.creditos / base.valor) * MOEDA_VALOR_REAIS));
}

export function buildValorCreditosMap(opcoes, { garantirLinhaMoeda = true } = {}) {
  const map = new Map();
  for (const op of opcoes || []) {
    const valor = valorOpcaoReais(op);
    if (!Number.isFinite(valor) || valor <= 0) continue;
    const creditos = Math.max(0, Math.round(Number(op.quantidade_creditos) || 0));
    if (creditos > 0) map.set(valor, creditos);
  }
  if (garantirLinhaMoeda && !mapTemValor(map, MOEDA_VALOR_REAIS)) {
    map.set(MOEDA_VALOR_REAIS, inferirCreditosMoeda(opcoes));
  }
  return map;
}

/** Opções ativas exibidas como presets no modal PIX (sem R$ 1,00 de moeda). */
export function filterOpcoesParaModalPix(opcoes) {
  return (opcoes || []).filter((op) => {
    const valor = valorOpcaoReais(op);
    return Number.isFinite(valor) && valor >= MIN_VALOR_PIX_MODAL;
  });
}

function lookupTabelaValor(map, valorReais) {
  if (!map || map.size === 0) return 0;
  const valor = Number(valorReais);
  if (!Number.isFinite(valor) || valor <= 0) return 0;
  if (map.has(valor)) return map.get(valor);
  const cents = Math.round(valor * 100);
  for (const [k, creditos] of map.entries()) {
    if (Math.round(Number(k) * 100) === cents) return creditos;
  }
  return 0;
}

/** Créditos da tabela para um valor em reais (ex.: 5 → 7). */
export function creditosParaValorEmReais(valorReais, tabelaPorValor) {
  return lookupTabelaValor(tabelaPorValor, valorReais);
}

/** Créditos por moeda R$ 1,00 conforme a linha da tabela. */
export function creditosPorMoeda(tabelaPorValor) {
  return creditosParaValorEmReais(MOEDA_VALOR_REAIS, tabelaPorValor);
}

/**
 * Corrige R$ 5 → 5× crédito/moeda quando existe faixa (ex.: R$ 5 → 7 créditos).
 */
export function ajustarCreditoContraProporcionalMoeda(qtd, valorReais, tabelaPorValor) {
  const valor = Number(valorReais);
  const n = parsePositiveInt(qtd);
  if (!n || !Number.isFinite(valor) || valor <= MOEDA_VALOR_REAIS) return n;

  const porMoeda = creditosPorMoeda(tabelaPorValor);
  const porFaixa = lookupTabelaValor(tabelaPorValor, valor);
  if (porFaixa <= 0 || porMoeda <= 0) return n;

  const proporcional = Math.round(valor * porMoeda);
  if (n === proporcional && porFaixa !== proporcional) {
    return porFaixa;
  }
  return n;
}

/** Aguarda webhook/POST do backend antes de creditar o PIX no saldo local. */
export const PIX_CREDITOS_SETTLE_MS = 800;

export function delay(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * @param {object|null} data — resposta de POST /creditos/, sincronizar PIX, etc.
 * @param {{ valorReais?: number, fallback?: number, tabelaPorValor?: Map<number, number> }} opts
 */
export function resolveCreditosConcedidos(data, { valorReais = 0, fallback = 0, tabelaPorValor } = {}) {
  const valor =
    Number(valorReais) ||
    Number(data?.valor_numero ?? data?.valor_pago ?? data?.valor) ||
    0;
  const fromTable = lookupTabelaValor(tabelaPorValor, valor);

  for (const field of [data?.quantidade_creditos, data?.creditos_concedidos]) {
    const fromApi = parsePositiveInt(field);
    if (fromApi) {
      return ajustarCreditoContraProporcionalMoeda(fromApi, valor, tabelaPorValor);
    }
  }

  // Faixa cadastrada (R$ 5, 10…) antes de hint local errado (ex. 5× moeda)
  if (fromTable > 0 && valor >= MIN_VALOR_PIX_MODAL) {
    return fromTable;
  }

  const hint = parsePositiveInt(fallback);
  if (hint) {
    return ajustarCreditoContraProporcionalMoeda(hint, valor, tabelaPorValor);
  }

  if (fromTable > 0) return fromTable;

  return 0;
}