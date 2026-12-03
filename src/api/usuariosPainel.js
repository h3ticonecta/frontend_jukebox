import { apiRequest } from './client';

/**
 * Contrato 15 — Usuários do painel administrativo (`/api/v1/usuarios-painel/`).
 * Auth: `Authorization: Token <token-admin>`.
 */

const BASE = '/api/v1/usuarios-painel/';

function usuariosPainelRequest(token, path = '', options = {}) {
  return apiRequest(`${BASE}${path}`, {
    token,
    tokenType: 'Token',
    ...options,
  });
}

function parseUsuarioList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.usuarios)) return data.usuarios;
  return [];
}

export async function fetchUsuariosPainelResumo(token) {
  return usuariosPainelRequest(token, 'resumo/');
}

export async function listUsuariosPainel(token, { search = '', cargo = '', ativo = '' } = {}) {
  const params = new URLSearchParams();
  const term = String(search || '').trim();
  if (term) params.set('search', term);
  if (cargo === 'administrador' || cargo === 'operador') params.set('cargo', cargo);
  if (ativo === 'true' || ativo === 'false') params.set('ativo', ativo);
  const query = params.toString();
  const data = await usuariosPainelRequest(token, query ? `?${query}` : '');
  return parseUsuarioList(data);
}

export function getUsuarioPainel(token, id) {
  return usuariosPainelRequest(token, `${id}/`);
}

export function createUsuarioPainel(token, body) {
  return usuariosPainelRequest(token, '', { method: 'POST', body });
}

export function updateUsuarioPainel(token, id, body) {
  return usuariosPainelRequest(token, `${id}/`, { method: 'PATCH', body });
}

export function deactivateUsuarioPainel(token, id) {
  return usuariosPainelRequest(token, `${id}/`, { method: 'DELETE' });
}

export function mapUsuarioPainelError(err, fallback = 'Erro na operação') {
  const code = err?.data?.error?.code;
  const apiMessage = err?.data?.error?.message || err?.data?.detail;
  if (code === 'CANNOT_DELETE_SELF') {
    return 'Você não pode desativar seu próprio usuário.';
  }
  if (code === 'FORBIDDEN') {
    return apiMessage || 'Sem permissão para esta ação.';
  }
  if (typeof apiMessage === 'string' && apiMessage.trim()) return apiMessage;
  return err?.message || fallback;
}