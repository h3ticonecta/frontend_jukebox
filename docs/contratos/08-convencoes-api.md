# Contrato 08 — Convenções da API

## Base URL

| Ambiente | Configuração |
|----------|--------------|
| Desenvolvimento | `VITE_API_BASE_URL=https://backendjukebox-dev.up.railway.app` |
| Produção | `VITE_API_BASE_URL` no Railway |

Definido em `src/api/config.js` → `API_BASE_URL` (fallback `https://backendjukebox-dev.up.railway.app`).

### Monitoramento (guia de integração backend)

| Endpoint | Arquivo | Uso no app |
|----------|---------|------------|
| `GET /health/` | `src/api/auth.js` → `checkHealth()` | Boot do `AuthProvider`; `status === 'ok'` |
| `GET /` | `src/api/serviceInfo.js` → `getServiceInfo()` | Boot do `AuthProvider`; fallback se health falhar |

Login da máquina exibe aviso se a API estiver inacessível (`apiReachable === false`).

---

## Autenticação

### App jukebox (este frontend)

```
Authorization: Maquina <token>
```

Token obtido em `POST /api/v1/maquinas/auth/`.

Implementado em `src/api/client.js` (`tokenType: 'Maquina'` por padrão).

`POST /api/v1/maquinas/auth/` e `POST /api/v1/auth/token/` passam `token: null` explicitamente — o client não injeta token do `localStorage` nesses logins (mesmo site `#/` + `#/admin`).

### Admin Django (não usar no app jukebox)

```
Authorization: Token <jwt>
```

---

## Formato de erro

```json
{
  "error": {
    "message": "Descrição legível do erro."
  }
}
```

Ou campos Django REST padrão: `detail`, `non_field_errors`.

O client lança `ApiError` com `message`, `status` e `data`.

Falha de rede (navegador: `Failed to fetch`, sem status HTTP) → `ApiError` com `status: 0` e mensagem fixa em português: **"Sem conexão com o servidor. Verifique a rede ou tente de novo."** (`src/lib/apiErrors.js`, `src/api/client.js`).

Banner vermelho no `JukeboxHeader`: `actionError` ou `library.error`. Erros de conectividade somem quando o catálogo em cache/IndexedDB volta a preencher a tela ou quando um refresh em segundo plano (`silent`) falha mas a UI já está servida do cache; tecla **cancelar** também limpa avisos de conectividade da biblioteca.

---

## Códigos HTTP

| Código | Uso no app |
|--------|------------|
| `200` | Sucesso |
| `201` | Criado (QR PIX) |
| `400` | Credenciais inválidas, body incorreto |
| `401` | Token inválido |
| `402` | Créditos insuficientes (futuro) |
| `404` | Recurso não encontrado |
| `500` | Erro interno |

---

## Endpoints utilizados pelo frontend

| Método | Endpoint | Contrato | Auth |
|--------|----------|----------|------|
| `POST` | `/api/v1/maquinas/auth/` | 01 | Público |
| `GET` | `/health/` | 08 | Público |
| `GET` | `/` | 08 | Público |
| `GET` | `/api/v1/maquinas/config/` | 01, 09 | Maquina |
| `GET` | `/api/v1/musicas/?prefix=...` | 02–04 | Maquina |
| `GET` | `/api/v1/maquinas/leitura/` | 06 | Maquina |
| `POST` | `/api/v1/maquinas/creditos/` | 06 | Maquina |
| `POST` | `/api/v1/maquinas/tocadas/` | 04 | Maquina |
| `GET` | `/api/v1/pagamentos/pix-creditos/opcoes/` | 14 | Maquina |
| `GET/POST/PATCH/DELETE` | `/api/v1/pagamentos/pix-creditos/` | 14 | Token admin |

### Máquinas (`/api/v1/maquinas/`) — escopo do app

| Token | Uso |
|-------|-----|
| **Maquina** `<token>` | App jukebox: biblioteca, config, créditos, tocadas, leitura |
| **Token** `<jwt>` admin | CRUD de máquinas no backoffice — **não** usado neste repo |

Eventos de crédito e música tocada: contratos [06](./06-creditos.md) e [04](./04-faixas.md). Cadastro/login/teclas: [01](./01-sessao-dispositivo.md) e [09](./09-teclas-maquina.md).

### Não utilizados (legado dos contratos antigos)

Estes endpoints **não existem** na integração atual:

- `GET /api/v1/session`
- `GET /api/v1/genres`
- `GET /api/v1/genres/{id}/artists`
- `GET /api/v1/albums/{id}/tracks`
- `GET /api/v1/queue`

A biblioteca é navegada exclusivamente via `GET /musicas/?prefix=...`.

### Corpo de `GET /musicas/` (navegação)

| Campo | Uso no front |
|-------|----------------|
| `folders[]` | SUCESSOS (raiz) e **ARTISTAS / BANDAS** ao trocar categoria |
| `totals.current_folders` | Contagem `(N)` no header de artistas (`albumsFolderTotal`) |
| `musicas` / `files` | Faixas no prefixo do artista ou categoria “flat” |
| `files_list` | **Somente busca** (`?q=`); vazio de propósito na navegação normal |

---

## CORS

O backend deve incluir a URL do frontend em `CORS_ALLOWED_ORIGINS` (ex.: `http://localhost:5173`, URL Railway do front).

## Fora de escopo neste frontend (guia backend)

| Item | Motivo |
|------|--------|
| Buckets CRUD (`/api/v1/buckets/`) | Admin / infra — não usado no jukebox |
| Login HTML Django `/admin/` | Não é API |
| Fila de reprodução na API | Contrato 05 — fila **local** até endpoint existir |
| Votação de músicas | Sem endpoint |

Áudio/imagem do R2 (`media_url`, `cover_url`) é domínio diferente; `<audio src>` e `<img src>` funcionam sem CORS extra no fetch.

---

## Variáveis de ambiente (frontend)

| Variável | Obrigatória | Descrição |
|----------|-------------|-----------|
| `VITE_API_BASE_URL` | Sim | URL base do backend Django |

---

## Versionamento

- Prefixo atual: `/api/v1/`
- Contratos deste repo: `docs/contratos/`
