/**
 * Quantidade de créditos concedidos — tabela Django (contrato 14) + respostas da API.
 * Vale para PIX, moeda e cédula.
 */

export function buildValorCreditosMap(opcoes) {
  const map = new Map();
  for (const op of opcoes || []) {
    const valor = Number(op.valor_pix_numero ?? op.valor);
    if (!Number.isFinite(valor) || valor <= 0) continue;
    const creditos = Math.max(0, Math.round(Number(op.quantidade_creditos) || 0));
    if (creditos > 0) map.set(valor, creditos);
  }
  return map;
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

/**
 * @param {object|null} data — resposta de POST /creditos/, sincronizar PIX, etc.
 * @param {{ valorReais?: number, fallback?: number, tabelaPorValor?: Map<number, number> }} opts
 */
export function resolveCreditosConcedidos(data, { valorReais = 0, fallback = 0, tabelaPorValor } = {}) {
  const candidates = [
    data?.creditos_concedidos,
    data?.quantidade_creditos,
    data?.creditos,
    data?.creditos_inseridos,
    data?.total_creditos,
    fallback,
  ];
  for (const candidate of candidates) {
    const n = Math.round(Number(candidate));
    if (Number.isFinite(n) && n > 0) return n;
  }

  const valor =
    Number(valorReais) ||
    Number(data?.valor_numero ?? data?.valor_pago ?? data?.valor) ||
    0;
  const fromTable = lookupTabelaValor(tabelaPorValor, valor);
  if (fromTable > 0) return fromTable;

  return 0;
}