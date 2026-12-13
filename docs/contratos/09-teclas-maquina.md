# Contrato 09 — Teclas da Máquina

> **Backend:** ações e teclas padrão definidas no contrato **`09-maquinas`** (`teclas[]` no login e em `GET /config/`). Ver também [01-sessao-dispositivo.md](./01-sessao-dispositivo.md).

## Componentes frontend

- `src/components/jukebox/KeysPanel.jsx` — painel read-only TECLAS
- `src/components/jukebox/JukeboxHeader.jsx` — botão ícone teclado
- `src/hooks/useKeyboardShortcuts.js` — listener global `keydown`
- `src/hooks/useJukeboxKeyboard.js` — zonas de foco e ativação pela tecla fila
- `src/lib/keyboard.js` — normalização e mapeamento
- `src/context/AuthContext.jsx` — persistência de `teclas`

## Descrição

Atalhos físicos do jukebox são configurados **somente no admin Django**. O app lê, exibe e reage — **não permite editar**.

## Status

| Funcionalidade | Status |
|----------------|--------|
| Painel TECLAS (label + tecla) | ✅ |
| Dados no login | ✅ |
| Refresh via `GET /maquinas/config/` | ✅ |
| Listener global | ✅ |
| Navegação estilo TAB (foco visual) | ✅ |
| Tecla crédito → inserir 1 crédito | ✅ |
| Tecla `tocar_cd` (Tocar CD) | ✅ |
| Tecla `vol` (botão único de volume) | ✅ |
| `comportamento_volume` persistido no login/config | ✅ |

---

## Ações padrão (backend)

| `acao` | Label padrão | Tecla padrão |
|--------|--------------|--------------|
| `cima` | Cima | `Q` |
| `baixo` | Baixo | `W` |
| `esquerda` | Esquerda | `E` |
| `direita` | Direita | `R` |
| `credito` | Crédito | `K` |
| `hits` | HITS | `I` |
| `fila` | Fila | `F` |
| `pular` | Pular | `P` |
| `tocar_cd` | Tocar CD | `C` |
| `vol` | Vol | `V` |
| `cancelar` | Cancelar | `Enter` |

`vol_mais` / `vol_menos` são **legado** — migram para `vol` (prioridade: tecla de `vol`, senão `vol_mais`, senão `vol_menos`). O admin remapeia só `tecla`; `label` vem do backend.

### `comportamento_volume` (API)

Login e `GET /config/` incluem:

```json
{
  "comportamento_volume": {
    "modo": "unico_botao",
    "toque_curto": "diminuir_5",
    "pressionar_segurar": "aumentar_continuo_5",
    "passo_percentual": 5
  }
}
```

| Gestão | Efeito no app (`useVolumeShortcuts`) |
|--------|--------------------------------------|
| Toque curto na tecla `vol` (soltar antes de 0,3 s) | −5% |
| Manter pressionado ≥ 0,3 s | +5% e +5% a cada 0,8 s até soltar |
| Soltar após pressão longa | interrompe o aumento; **não** aplica −5% do toque curto |
| Auto-repeat do SO (`event.repeat`) | ignorado (sem comandos duplicados) |

Volume inicial padrão **75%** (`DEFAULT_VOLUME_PERCENT`); sempre limitado a 0–100%. O front usa a **tecla** de `vol` (ou legado `vol_mais`/`vol_menos`); na jukebox física pode estar mapeada em `P` — o listener exclui essa tecla das outras ações em `useKeyboardShortcuts`.

### Vídeo em tela cheia

Com uma faixa de vídeo (MP4) tocando em tela cheia (`VideoStage`), **qualquer tecla** minimiza o vídeo para o mini player (~380 px, canto superior direito) — a tecla também executa sua ação normal (navegar, `fila`, crédito…), permitindo montar a fila de espera durante o clipe. O mini player **volta sozinho à tela cheia após 3 minutos**; toque nele (ou no botão maximizar) expande antes disso.

---

## Origem dos dados

### No login

`POST /api/v1/maquinas/auth/` → campo `teclas`:

```json
[
  { "acao": "cima", "label": "Cima", "tecla": "Q" },
  { "acao": "baixo", "label": "Baixo", "tecla": "W" },
  { "acao": "esquerda", "label": "Esquerda", "tecla": "E" },
  { "acao": "direita", "label": "Direita", "tecla": "R" },
  { "acao": "credito", "label": "Crédito", "tecla": "K" },
  { "acao": "hits", "label": "HITS", "tecla": "I" },
  { "acao": "fila", "label": "Fila", "tecla": "F" },
  { "acao": "pular", "label": "Pular", "tecla": "P" },
  { "acao": "tocar_cd", "label": "Tocar CD", "tecla": "C" },
  { "acao": "vol", "label": "Vol", "tecla": "V" },
  { "acao": "cancelar", "label": "Cancelar", "tecla": "Enter" }
]
```

### Atualizar sem relogar

`GET /api/v1/maquinas/config/` — resposta inclui `updated_at`. O app compara com `config_updated_at` em `localStorage` e só reaplica se mudou; **poll** a cada 5 min e ao **focar** a janela (`src/lib/maquinaConfigSync.js`). Abrir o painel TECLAS força refresh (`force: true`). Ver contrato [01](./01-sessao-dispositivo.md).

---

## UI do painel TECLAS

| Esquerda | Direita |
|----------|---------|
| `label` (Cima, Crédito…) | `tecla` (Q, K, PgUp, ↵) |

Ordenação fixa em `TECLAS_DISPLAY_ORDER` (`src/lib/keyboard.js`).

Valores especiais de exibição:

| `tecla` API | Exibido |
|-------------|---------|
| `Enter` | ↵ |
| `PgUp` | PgUp |
| `PgDn` | PgDn |

---

## Mapeamento `acao` → comportamento

| `acao` | Comportamento no front |
|--------|------------------------|
| `cima` | Sobe no fluxo vertical: faixa anterior, linha anterior de artistas (mesma coluna) ou, na 1ª linha de artistas, volta ao SUCESSO focado |
| `baixo` | Desce no fluxo vertical: do SUCESSO para o 1º artista; entre linhas do grid (mesma coluna); da última linha de artistas para a lista de músicas; da **última faixa** (ou última linha de artistas sem faixas) para o CTA **Pagar com PIX** |
| `esquerda` | No **carrossel SUCESSOS**: gênero anterior (loop infinito). No **grid de artistas**: célula à esquerda; no início da linha, última célula da linha de cima; no 1º artista, volta ao SUCESSO |
| `direita` | No **carrossel SUCESSOS**: próximo gênero (loop infinito). No **grid de artistas**: célula à direita; no fim da linha, primeira célula da linha de baixo |
| `credito` | `handleInsertCredit()` → POST créditos + toast |
| `hits` | Foco na seção SUCESSOS + scroll |
| `fila` | **Ativa** o item focado: destaca fila (2s) e, se o foco está em uma faixa, adiciona à fila local. Com faixas visíveis e foco ainda em `genres`/`albums`, desce o foco para a lista e enfileira a faixa destacada. Na zona `pix`, abre o modal PIX |
| `pular` | Pula faixa e toca próxima da fila |
| `tocar_cd` | Aliases normalizados no front: `tocar`, `selecionar`, `tocar_faixa`, etc. → `tocar_cd`. **Zona `genres`:** sem artistas e com faixas flat, confirma a 1ª faixa; senão foco no 1º artista. **Zona `albums`:** só desce o foco para a lista e destaca a **1ª faixa** (não toca nem enfileira). **Zona `tracks`:** confirma a faixa focada — com o player livre, toca na hora; com música em reprodução, entra no **final da fila** (não substitui a atual). **Zona `pix`:** abre o modal PIX. Não enfileira o álbum inteiro |
| `pix` | Abre o modal PIX (se o backend cadastrar essa ação nas teclas da máquina) |
| `vol` | Toque curto −5%; segurar ≥0,3 s sobe +5% a cada 0,8 s (ver `useVolumeShortcuts`, passo `VOLUME_STEP_DELTA` = 5% em `storage.js`). Cada mudança abre o `VolumePopup` central — some ~1,6 s após a última alteração |
| `cancelar` | Fecha painéis e limpa erros |

### Zonas de foco (`useJukeboxKeyboard`)

| Zona | Destaque visual | Teclas que movem |
|------|-----------------|------------------|
| `genres` | Moldura laranja em volta de **toda a faixa** do carrossel (`.genre-carousel-focus`) + anel ciano no vinil do gênero focado (cópia do meio) + **retângulo** em volta do card do gênero (vinil + nome; âmbar se selecionado, ciano se focado) | `esquerda` / `direita` (loop no carrossel); `baixo` → 1º artista |
| `albums` | Anel ciano no card do artista | `esquerda` / `direita` (grid 3 col., quebra de linha); `cima` / `baixo` (mesma coluna) |
| `tracks` | Linha ciano na lista de músicas | `cima` / `baixo`; `cima` no topo volta aos artistas; `baixo` na última faixa → CTA PIX. Com **um único artista** na pasta, `cima`/`baixo` na zona `albums` navegam a lista de faixas |
| `pix` | Anel âmbar no botão **Pagar com PIX** (centro do rodapé) | `cima` volta à última faixa (ou artistas); `fila` / `tocar_cd` abre o PIX |

### Modal PIX aberto

Com o modal de valor/QR aberto, as teclas **deixam a biblioteca e o CTA do rodapé** e passam a navegar só dentro do diálogo (`PixModal.handleAction`):

| `acao` | No modal |
|--------|----------|
| `esquerda` / `direita` / `cima` / `baixo` | Grid 2 colunas das opções ativas (`GET /pix-creditos/opcoes/`); `baixo` no último valor vai para **Gerar QR**; no QR, alterna copiar ↔ escolher outro valor |
| `fila` / `tocar_cd` / `pix` | Confirma o controle focado: gera o QR do valor destacado; no QR copia o código (ou volta a escolher valor se estiver expirado) |
| `cancelar` | Fecha o modal |
| `credito` / `pular` / `vol_*` | Continuam valendo por baixo (crédito, pular faixa, volume) |

O anel âmbar do CTA do rodapé some enquanto o modal está aberto; o controle focado no diálogo recebe o mesmo anel.

As setas **não disparam clique** (não tocam música). Toque/mouse continuam com o comportamento anterior. No grid de artistas, o 1º `tocar_cd` leva o foco às faixas; o 2º confirma (`tocar_cd` toca ou enfileira; `fila` sempre adiciona à fila).

---

## Normalização de teclas

```javascript
// src/lib/keyboard.js
"Enter"  → event.key === "Enter"
"PgUp"   → event.key === "PageUp"
"PgDn"   → event.key === "PageDown"
"Q"      → case insensitive (trim na tecla vinda da API)
```

`acao` desconhecida com alias (`selecionar`, `tocar_faixa`…) é mapeada para `tocar_cd`. Se duas ações usarem a mesma tecla, prevalece uma ação reconhecida pelo front (`KNOWN_MACHINE_ACOES`).

Teclas são ignoradas quando o foco está em `input`, `textarea` ou `select`.

---

## Código de referência

```javascript
const keyboard = useJukeboxKeyboard({ library, onAddToQueue, ... });
useKeyboardShortcuts({ teclas, onAction: keyboard.handleKeyboardAction });
```

Implementado em `src/App.jsx` + `src/hooks/useJukeboxKeyboard.js`.
