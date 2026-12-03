import { apiRequest } from './client';

export async function loginMaquina(usuario, senha) {
  return apiRequest('/api/v1/maquinas/auth/', {
    method: 'POST',
    body: { usuario, senha },
    // Não reutilizar token admin na autenticação da máquina.
    token: null,
  });
}

export async function loginAdmin(username, password) {
  const data = await apiRequest('/api/v1/auth/token/', {
    method: 'POST',
    body: { username, password },
    // Sem Authorization: sessão da jukebox no mesmo origin (localStorage)
    // faria o client enviar Token/Maquina e o backend respondia "Token inválido".
    token: null,
  });
  return data.token;
}

export async function checkHealth() {
  return apiRequest('/health/');
}
