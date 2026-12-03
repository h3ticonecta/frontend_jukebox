/** Janela para somar pulsos do aceitador antes de um único POST /creditos/. */
export const INSERCAO_CEDULA_AGRUPAR_MS = 500;

const ORIGENS_AGREGAR = new Set(['cedula', 'nota']);

export function deveAgregarInsercaoFisica(origem) {
  return ORIGENS_AGREGAR.has(String(origem || '').toLowerCase());
}

/** Frontend usa `cedula`; Django: `nota`. */
export function origemCreditoParaApi(origem) {
  const key = String(origem || 'moeda').toLowerCase();
  if (key === 'cedula') return 'nota';
  return key;
}

export function criarBufferInsercaoAgregada(flushFn, windowMs = INSERCAO_CEDULA_AGRUPAR_MS) {
  const state = { valor: 0, origem: null, timer: null };

  const cancelar = () => {
    state.valor = 0;
    state.origem = null;
    if (state.timer) {
      window.clearTimeout(state.timer);
      state.timer = null;
    }
  };

  const concluir = () => {
    state.timer = null;
    const total = Number(Number(state.valor).toFixed(2));
    const origem = state.origem;
    state.valor = 0;
    state.origem = null;
    if (total > 0 && origem) {
      flushFn(total, origem);
    }
  };

  const enfileirar = (valor, origem) => {
    const parcela = Number(Number(valor).toFixed(2));
    if (!Number.isFinite(parcela) || parcela <= 0) return;
    state.valor = Number((state.valor + parcela).toFixed(2));
    state.origem = state.origem || origem;
    if (state.timer) window.clearTimeout(state.timer);
    state.timer = window.setTimeout(concluir, windowMs);
  };

  return { enfileirar, cancelar };
}