import { formatBRL } from './billing';

function origemLabel(origem) {
  const key = String(origem || 'moeda').toLowerCase();
  if (key === 'pix') return 'PIX';
  if (key === 'nota' || key === 'cedula') return 'cédula';
  if (key === 'moeda') return 'moeda';
  return null;
}

/** Texto do toast após créditos concedidos (compra / inserção). */
export function mensagemInsercaoCredito(qtd, { valorInserido, origem } = {}) {
  const n = Math.max(0, Math.round(Number(qtd) || 0));
  if (!n) return null;

  const base = `+${n} crédito${n > 1 ? 's' : ''}`;
  const valor = Number(valorInserido);
  const label = origemLabel(origem);

  if (label === 'PIX') {
    return `${base} — PIX`;
  }

  if (Number.isFinite(valor) && valor > 0) {
    const reais = formatBRL(valor);
    if (label === 'cédula') return `${base} · ${reais}`;
    if (label === 'moeda' && valor !== 1) return `${base} · ${reais}`;
  }

  return base;
}