# Contrato 06 — Créditos

## Componentes frontend

- `src/components/jukebox/PlayerBar.jsx` — saldo + botão inserir
- `src/components/shared/CreditToast.jsx` — confirmação ao inserir/comprar créditos + bônus roleta
- `src/lib/creditInsertMessage.js` — `mensagemInsercaoCredito()` (texto do toast)
- `src/App.jsx` — `handleInsertCredit()`, `registrarInsercaoFisica()`, tabela `buildValorCreditosMap`
- `src/lib/creditosConcedidos.js` — `resolveCreditosConcedidos()` (moeda, cédula, PIX)
- `src/lib/storage.js` — saldo por máquina (`localStorage`) + `hydrateCreditsBalance()`
- `src/lib/idbCredits.js` — backup do saldo em IndexedDB (sobrevive a alguns perfis kiosk)

## Descrição

Créditos são a moeda para tocar músicas. O backend **registra inserções**; o saldo exibido é **gerenciado no frontend** (`localStorage` por `maquina_id` + backup IndexedDB). Ao abrir o app, `hydrateCreditsBalance()` reconcilia os dois e mantém o maior valor válido.

## Status

| Funcionalidade | Status |
|----------------|--------|
| Exibição no rodapé | ✅ |
| Inserir moeda (botão / tecla — R$ 1,00) | ✅ |
| Inserir cédula (`origem: cedula`, valor em reais) | ✅ API + `window.jukeboxRegistrarCredito` |
| Créditos conforme tabela Django (contrato 14) | ✅ |
| Toast ao inserir créditos (moeda/cédula/noteiro/PIX) | ✅ |
| Toast bônus roleta (+50%) | ✅ |
| Débito ao tocar (1 crédito) | ✅ |
| Débito ao adicionar à fila (1 crédito por item) | ✅ |
| `GET` saldo no backend | ❌ Não existe |

---

## Endpoint: registrar crédito

### `POST /api/v1/maquinas/creditos/`

```
Authorization: Maquina <token>
```

#### Request

```json
{
  "valor": 1.00,
  "origem": "moeda"
}
```

#### Response `200 OK`

Registro criado no backend. O front usa **`quantidade_creditos`** na resposta (prioridade); depois consulta a tabela valor→créditos de `GET /pagamentos/pix-creditos/opcoes/` (contrato [14](./14-pix-creditos-config.md)). **Não** multiplica o valor em R$ pela taxa da moeda:

```javascript
const qtd = resolveCreditosConcedidos(data, { valorReais: valor, tabelaPorValor })
addCredits(qtd)
```

Exemplo com tabela padrão: moeda R$ 1,00 sem linha na tabela → 0 créditos e mensagem de erro; cédula R$ 5,00 → 7 créditos.

---

## Fluxos de inserção

| Origem | `origem` no POST | Comportamento |
|--------|------------------|---------------|
| Pulsos do **noteiro** (tecla `noteiro`, padrão **Z**) | `nota` | 1 pulso = R$ 1; pulsos com intervalo &lt; **3 s** entre si = uma inserção. Créditos pela tabela Django. Toast ao fechar o lote. |
| Clique no ícone de moedas (`PlayerBar`) | `moeda` | `POST` com `valor: 1.00`; créditos = tabela/API |
| Tecla `credito` (padrão K) | `moeda` | Idem |
| Aceitador de cédulas / integração | `cedula` ou `nota` | `window.jukeboxRegistrarCredito(valorReais, 'cedula')` — pulsos na mesma janela (~500 ms) são **somados** em um único POST (ex.: 5× R$ 1 → R$ 5 → faixa de 7 créditos). Moeda continua 1 pulso = R$ 1. |
| CTA **Pagar com PIX** (centro do rodapé) | (backend `pix`) | Modal → QR — contratos [13](./13-pix-mercadopago.md) e [14](./14-pix-creditos-config.md). Sem `POST /creditos/` no front após aprovação. |

A tabela no Django define **quantos créditos** cada valor em reais concede para **moeda, cédula e PIX** (mesmo mapa no front após login e ao abrir o modal PIX).

---

## Débito ao tocar

```javascript
// src/api/config.js
CREDITS_PER_SONG = 1

handlePlay(track)
  → botão sempre clicável; if (credits < 1) mensagem "Créditos insuficientes" no header
  → POST /maquinas/tocadas/
  → deductCredits(1)

handleAddToQueue(track)
  → botão sempre clicável; if (credits < 1) mensagem "Créditos insuficientes"
  → deductCredits(1) ao adicionar (crédito já reservado — não debita de novo ao tocar da fila)
```

---

## Persistência local

| Chave / store | Conteúdo |
|-------|----------|
| `jukebox_credits_by_maquina` | JSON `{ "<maquina_id>": saldo, "u:<usuario>": saldo }` |
| `jukebox_credits_balance` | Legado espelhado (último saldo gravado) |
| IndexedDB `jukebox_persist` / `credits` | Backup por chave (`id`, `u:<usuario>`, `default`) + snapshot `__snapshot__` |

Leitura usa o **maior** saldo entre todas as chaves da máquina, legado `jukebox_credits_balance` e IndexedDB (evita `0` em uma chave mascarar saldo válido em outra).

Gravação espelha o saldo em **todas** as chaves; flush no `visibilitychange`, `beforeunload` e a cada **15 s**; `navigator.storage.persist()` no boot.

Funções: `getCreditsBalance()`, `setCreditsBalance()`, `addCredits()`, `deductCredits()`, `hydrateCreditsBalance()`, `flushCreditsPersistence()`, `requestCreditsStoragePersist()` em `src/lib/storage.js`.

Logout da máquina **não** apaga créditos (mesma chave ao entrar de novo).

---

## Mapeamento na UI

| Estado | Elemento |
|--------|----------|
| `credits` | Número ao lado do ícone `Coins` no rodapé (atualiza ao inserir) |
| `creditToastVisible` | Inserção de créditos e bônus roleta; canto inferior esquerdo, ~3 s (ex.: `+7 créditos · R$ 5,00`, `+14 créditos — PIX`) |

---

## Leitura de faturamento

- `src/components/jukebox/BillingModal.jsx`
- `src/components/jukebox/PeriodCalendar.jsx`
- `src/api/maquinas.js` → `fetchLeitura()`
- Botão **Leitura** no `JukeboxHeader`

### `GET /api/v1/maquinas/leitura/?data_inicio=YYYY-MM-DD&data_fim=YYYY-MM-DD`

```
Authorization: Maquina <token>
```

Não enviar `maquina_id` — o backend filtra pela máquina do token.

| Query | Uso |
|-------|-----|
| `data_inicio` + `data_fim` | Presets e período personalizado (datas **inclusive**) |
| Omitir as duas | **Todo período** |

Aliases aceitos pelo backend: `inicio` / `fim` — o front envia **`data_inicio` / `data_fim`**.

#### Response `200`

```json
{
  "maquina_id": 1,
  "nome_jukebox": "Bar Central",
  "data_inicio": "2026-09-10",
  "data_fim": "2026-09-14",
  "faturamento": "45.00",
  "faturamento_total": "45.00",
  "faturamento_pix_numero": 20.0,
  "faturamento_dinheiro_numero": 25.0,
  "valor": "45.00",
  "creditos": 21,
  "total_creditos": 21,
  "transacoes": 9,
  "count": 9,
  "tocadas": 32
}
```

| UI | Campo |
|----|--------|
| Faturamento total (R$) | `faturamento` / `faturamento_total` / `valor_total` / `valor` (`parseFloat`) |
| PIX / Dinheiro | `faturamento_pix_numero`, `faturamento_dinheiro_numero` (ou strings `faturamento_pix` / `faturamento_dinheiro`) |
| Créditos concedidos | `creditos` / `total_creditos` / `creditos_inseridos` (soma `quantidade_creditos`) |
| Transações | `transacoes` / `total_transacoes` / `count` / `quantidade` |
| Nome da máquina | `nome_jukebox` |
| Músicas tocadas (informativo) | `tocadas` — **não** entra no faturamento |

Faturamento = soma em R$ dos registros no período; **PIX** vs **Dinheiro** espelham o painel admin. **Créditos** = soma concedida; **transações** = quantidade de `POST /creditos/`.

`401` `{ "error": { "code": "UNAUTHORIZED", "message": "..." } }` — modal exibe a mensagem.

Se a rede falhar (exceto 401), fallback local `jukebox_billing_events`.

---

## Pendências

- [ ] Endpoint `GET` de saldo sincronizado com backend
- [x] Valores moeda / cédula / PIX → créditos (tabela contrato [14](./14-pix-creditos-config.md))
- [x] Fluxo LEITURA / faturamento (`GET /api/v1/maquinas/leitura/`)
