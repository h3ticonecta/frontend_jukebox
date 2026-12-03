# Contrato 15 — Usuários do painel administrativo

## Identificação

| Campo | Valor |
|---|---|
| **ID** | `15-usuarios-painel` |
| **Base path** | `/api/v1/usuarios-painel/` |
| **Frontend** | Aba **Usuários** em `/#/admin` |
| **Status** | ✅ API + frontend (aba Usuários) |

## Componentes frontend

- `src/api/usuariosPainel.js` — listagem, resumo, CRUD, `mapUsuarioPainelError()`
- `src/components/admin/AdminUsuariosTab.jsx` — tabela, busca, filtros, formulário criar/editar
- `src/components/admin/AdminDashboard.jsx` — aba **Usuários**
- `src/components/admin/AdminPage.jsx` — gate de login admin (Token)

## Descrição

Cadastro e gestão dos **usuários com acesso ao painel** (`POST /api/v1/auth/token/`). Não confundir com o login da **máquina** (`POST /api/v1/maquinas/auth/`).

### Banco de dados

| Tabela | Modelo | Uso |
|---|---|---|
| `auth_user` (Django) | `User` | Login, senha (hash), `is_staff`, `is_active` |
| `contas_perfilpainel` | `PerfilPainel` | Nome de exibição, telefone, cargo, observação |

Novo usuário do painel é criado com `is_staff=true` (obrigatório para uso da API protegida).

### Perfis (`cargo`)

| Valor | Quem |
|---|---|
| `administrador` | Pode criar, editar e desativar outros usuários |
| `operador` | Pode consultar lista/resumo; não altera cadastros |

Superusuários Django (`is_superuser`) têm permissão total independentemente do cargo.

## Status

| Funcionalidade | Status |
|---|---|
| `GET /usuarios-painel/` + busca/filtros | ✅ |
| `GET /usuarios-painel/resumo/` | ✅ |
| `POST` / `PATCH` / `DELETE` (desativar) | ✅ UI condicionada a `pode_gerenciar` |
| Operador: somente leitura | ✅ |

## Autenticação

| Header | Quem |
|---|---|
| `Authorization: Token <token-admin>` | Após `POST /api/v1/auth/token/` |

## Endpoints

### `GET /api/v1/usuarios-painel/`

Lista usuários do painel (`is_staff=true`).

| Query | Descrição |
|---|---|
| `search` | Busca em username, e-mail, nomes e `nome_exibicao` |
| `cargo` | `administrador` ou `operador` |
| `ativo` | `true` / `false` — filtra `is_active` |

### `POST /api/v1/usuarios-painel/`

Somente **administrador** do painel ou superuser.

```json
{
  "username": "maria",
  "password": "senha-segura",
  "email": "maria@exemplo.com",
  "nome_exibicao": "Maria Souza",
  "telefone": "11999999999",
  "cargo": "operador",
  "observacao": "",
  "is_active": true
}
```

Resposta `201` — mesmo schema do item da lista (sem `password`).

### `GET|PATCH /api/v1/usuarios-painel/{id}/`

Leitura: qualquer staff. Escrita: administrador ou superuser.

`PATCH` — `password` opcional (só altera se informado).

### `DELETE /api/v1/usuarios-painel/{id}/`

Desativa o usuário (`is_active=false`). Não remove linhas do banco.

| Erro | Código |
|---|---|
| Tentar desativar a si mesmo | `CANNOT_DELETE_SELF` |
| Operador tenta desativar superuser | `FORBIDDEN` |

### `GET /api/v1/usuarios-painel/resumo/`

```json
{
  "total_usuarios": 5,
  "usuarios_ativos": 4,
  "usuarios_inativos": 1,
  "usuario_atual_id": 1,
  "pode_gerenciar": true
}
```

## Item da lista (`200`)

```json
{
  "id": 2,
  "username": "maria",
  "email": "maria@exemplo.com",
  "first_name": "",
  "last_name": "",
  "nome_exibicao": "Maria Souza",
  "telefone": "11999999999",
  "cargo": "operador",
  "observacao": "",
  "is_active": true,
  "is_staff": true,
  "is_superuser": false,
  "date_joined": "2026-03-06T15:00:00Z",
  "last_login": null,
  "criado_em": "2026-03-06T15:00:00Z",
  "atualizado_em": "2026-03-06T15:00:00Z"
}
```

## Mapeamento na UI (`AdminUsuariosTab`)

| API | UI |
|---|---|
| `resumo.*` | Três cards: total, ativos, inativos |
| `pode_gerenciar === false` | Oculta criar, salvar e desativar |
| `search`, `cargo`, `ativo` | Filtros no topo; lista recarrega ao mudar |
| `DELETE` | Botão "Desativar" + confirmação |
| `401` | `onAuthError` → logout do painel |

## Migração (backend)

```bash
python manage.py migrate contas
```

A migração `0002` cria `PerfilPainel` para usuários staff existentes (superuser → cargo `administrador`).