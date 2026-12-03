# Contrato 14 — Configuração de créditos PIX

> **ID:** `14-pix-creditos-config`  
> **Base path:** `/api/v1/pagamentos/pix-creditos/`

## Componentes frontend

- `src/api/pagamentos.js` — `fetchPixCreditoOpcoes()`, CRUD admin, `resolvePixCreditosConcedidos()`
- `src/lib/creditosConcedidos.js` — `buildValorCreditosMap()`, `resolveCreditosConcedidos()` (moeda, cédula, PIX)
- `src/components/jukebox/PixModal.jsx` — botões a partir de `GET .../opcoes/` (`R$ X → N créditos`)
- `src/App.jsx` — `refreshCreditosTabela()`, `registrarInsercaoFisica()`, `handlePixApproved()`; `window.jukeboxRegistrarCredito(valor, origem)` para cédulas
- `src/components/admin/AdminPixCreditosTab.jsx` — aba **PIX créditos** no painel `#/admin`
- `src/components/admin/AdminDashboard.jsx` — navegação da aba

## Descrição

Define os **valores em reais** (botões PIX e referência para moeda/cédula) e a **quantidade de créditos** concedida na máquina para **PIX, moeda e cédula**.

Editável no painel `#/admin` (aba **PIX créditos**) e no **Django Admin** → **Pagamentos** → **créditos (configuração)** (item abaixo de *Contas Mercado Pago*).

A relação **R$ 1 = 1 crédito não é fixa** — só a tabela do backend (e `creditos_concedidos` nas respostas) vale para as três modalidades (contrato [06](./06-creditos.md)).

### PostgreSQL (backend)

| Modelo | Uso |
|---|---|
| `PixCreditoOpcao` | `valor_pix` (único), `quantidade_creditos`, `ordem`, `ativo` |
| `PixCobranca.creditos_concedidos` | Congelado ao gerar o QR |

Ao aprovar o PIX, o crédito em `maquinas.Credito` usa `creditos_concedidos` (não o valor em reais pago). O front faz o mesmo no saldo local.

## Status

| Funcionalidade | Status |
|----------------|--------|
| `GET /pix-creditos/opcoes/` na jukebox | ✅ |
| Modal: `R$ X → N créditos` + POST `valor_pix_numero` | ✅ |
| Aprovação: `addCredits(quantidade_creditos)` | ✅ |
| Fallback para valores da migração se a API falhar | ✅ |
| CRUD no painel `#/admin` (Token admin) | ✅ |
| Django Admin (`PixCreditoOpcao`) | ✅ Backend |

---

## 1. Jukebox — listar opções ativas

```
GET /api/v1/pagamentos/pix-creditos/opcoes/
Authorization: Maquina <token>
```

### Response `200`

```json
{
  "opcoes": [
    {
      "id": 1,
      "valor_pix": "5.00",
      "valor_pix_numero": 5.0,
      "quantidade_creditos": 5,
      "ordem": 1
    },
    {
      "id": 2,
      "valor_pix": "10.00",
      "valor_pix_numero": 10.0,
      "quantidade_creditos": 12,
      "ordem": 2
    }
  ]
}
```

O front aceita `{ opcoes }`, `{ results }` ou array cru. Ordena por `ordem`, depois por valor.

| Campo | Uso na UI |
|---|---|
| `valor_pix_numero` | Rótulo `formatBRL`, body do `POST /pix/qrcode/` |
| `quantidade_creditos` | Subtítulo do botão e créditos após aprovação |
| `id` | Seleção / teclado no modal |

Lista vazia → aviso para cadastrar opções. Erro de rede (exceto 401) → presets `PIX_CREDITOS_PADRAO` (só valores ≥ R$ 5 no modal).

---

## 2. Admin — CRUD completo

```
GET    /api/v1/pagamentos/pix-creditos/
POST   /api/v1/pagamentos/pix-creditos/
GET    /api/v1/pagamentos/pix-creditos/{id}/
PUT    /api/v1/pagamentos/pix-creditos/{id}/
PATCH  /api/v1/pagamentos/pix-creditos/{id}/
DELETE /api/v1/pagamentos/pix-creditos/{id}/
Authorization: Token <token-admin>
```

A jukebox também pode chamar `GET /api/v1/pagamentos/pix-creditos/` (somente `ativo`) com header `Maquina`; o modal usa **`/opcoes/`**.

### Body (criar/atualizar)

```json
{
  "valor_pix": "5.00",
  "quantidade_creditos": 8,
  "ordem": 1,
  "ativo": true
}
```

| Situação | Tratamento no painel |
|---|---|
| 400/401 no GET | Sessão expirada → volta ao login |
| 400 no POST/PATCH (ex.: `valor_pix` duplicado) | Mensagem inline |
| 401 no salvar/excluir | Sessão expirada |
| `204` no DELETE | Sucesso; recarrega a lista |

---

## 3. Valores padrão (migração)

| Valor (R$) | Créditos iniciais (migração antiga) | Observação |
|---|---|---|
| R$ 1,00 | — | **Não vem na migração** — cadastrar para **moedas** (painel `#/admin` → botão *Cadastrar R$ 1,00* ou Django). |
| R$ 5,00 | 7 (ou 5 em migrações 1:1) | Botão PIX |
| R$ 10,00 | 14 | Botão PIX |
| R$ 20,00 | 28 | Botão PIX |
| R$ 50,00 | 56 | Botão PIX |
| R$ 100,00 | 112 | Botão PIX |

Enquanto R$ 1,00 não existir no banco, o jukebox **infere** créditos da moeda pela proporção da menor faixa (`inferirCreditosMoeda`). O modal PIX **não** lista valores &lt; R$ 5 (`filterOpcoesParaModalPix`).

Fallback offline: `PIX_CREDITOS_PADRAO` em `pagamentos.js` (sem R$ 1 no modal; mapa local inclui moeda via `buildValorCreditosMap`).

---

## Fluxo na jukebox

```
1. Abre o modal PIX → GET /pagamentos/pix-creditos/opcoes/
2. Botões: formatBRL(valor_pix_numero) + "N créditos"
3. POST /pagamentos/pix/qrcode/ { valor: valor_pix_numero }
4. QR / sincronizar traz quantidade_creditos (congelado em creditos_concedidos)
5. status=aprovado → addCredits(quantidade_creditos) + toast
6. Roleta: session.total soma o valor pago em R$ (faixas da roleta são por valor inserido)
```

Não há `POST /maquinas/creditos/` neste fluxo — o backend já lançou `origem: pix` com `creditos_concedidos`.

## Regras de negócio no front

1. Carregar as opções **ao abrir** o modal; o POST do QR usa `valor_pix_numero`.
2. Saldo local e toast usam `quantidade_creditos` / `creditos_concedidos` da cobrança — nunca assumir R$ 1 = 1 crédito.
3. Fallback 1:1 só se a API de opções estiver fora (máquina offline).
4. Evento local de faturamento: `valor` = reais pagos, `creditos` = quantidade concedida.

## Pendências

- [ ] Conta Mercado Pago no painel `#/admin` (continua só no Django Admin — contrato 13)
