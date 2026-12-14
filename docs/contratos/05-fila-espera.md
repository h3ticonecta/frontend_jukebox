# Contrato 05 — Fila de Espera

## Componentes frontend

- `src/components/jukebox/WaitQueuePanel.jsx`
- `src/components/jukebox/PlayerBar.jsx` — contador "em espera"
- `src/App.jsx` — `queue` (estado React + `localStorage`)
- `src/lib/storage.js` — `getSessionQueue()`, `commit` síncrono via `setSessionQueue()`, `hydrateSessionQueue()`, `setSessionCurrentSong()`
- `src/lib/idbCredits.js` — store IndexedDB `session` (fila + faixa atual por máquina)
- `src/lib/queueMediaCache.js` — pré-cache das próximas 5 faixas
- `public/sw.js` — Cache Storage (áudios da fila + capas R2)

## Descrição

Exibe músicas aguardando reprodução e a faixa **tocando agora** com equalizador animado.

## Status

| Funcionalidade | Status |
|----------------|--------|
| UI da fila | ✅ |
| Adicionar via tecla/botão "fila" | ✅ |
| Seleção de faixa com player ocupado entra na fila (não substitui a atual) | ✅ |
| Destaque ao pressionar tecla "fila" | ✅ |
| Pular faixa (tecla + player) | ✅ |
| Persistência / API backend | ❌ |
| Fila persistida (`localStorage` + IndexedDB, sobrevive reboot) | ✅ |
| Autoplay ao religar a máquina (retry até iniciar) | ✅ |
| Retomada se o player falhou mas ainda mostra faixa (0:00) | ✅ |
| `media_url`/`cover_url` da fila atualizados pelo cache IDB ao tocar | ✅ |
| Pré-cache das próximas 5 faixas (Cache Storage) | ✅ |
| Sincronização entre terminais | ❌ |

> A fila **não** está no backend. Metadados ficam em `localStorage` (`jukebox_session_queue`) com backup em IndexedDB (`jukebox_persist` / store `session`, por `maquina_id`). Cada alteração na fila grava **na hora** (`commitQueue` → `setSessionQueue`); flush a cada 15 s junto com créditos. No boot, `hydrateSessionQueue()` usa a fila **mais longa** entre local e IDB (evita ficar só com a faixa atual se o `localStorage` perder itens no reboot). A faixa **em reprodução** permanece na posição 0 da fila (`playbackStarted: true`). `jukebox_session_current_song` é espelho auxiliar. A retomada automática espera `queueReady` após o hydrate. Se a mídia falhar ao carregar, o player **não** mantém faixa fantasma: limpa o estado, remove `fila[0]` e tenta a próxima. Antes de tocar, `refreshTrackFromCatalog` reconcilia `media_url` e capa com o cache offline (IndexedDB). Pré-cache das próximas **5** faixas no Cache Storage via Service Worker; MP4 em streaming direto.

---

## Estrutura local de um item

```javascript
{
  id: track.key,           // chave R2 (pode repetir na fila)
  queueEntryId: "Musicas/.../song.mp3-m4abc2-0", // único por linha — evita colapsar duplicatas
  key: "Musicas/.../song.mp3",
  title: "Yesterday",
  artist: "Beatles",       // de folder_path (contrato 04)
  cover: "https://...",    // cover_url ou capa do álbum
  media_url: "https://..."
}
```

Ao enfileirar, o front gera `queueEntryId`. Filas antigas sem o campo recebem `*-slot-N` ao carregar do `localStorage`. Remover/tocar a frente usa **uma** linha por vez — a mesma música pode aparecer várias vezes até ser tocada.

---

## Mapeamento na UI

| Campo | Elemento |
|-------|----------|
| `title` | Título na fila |
| `artist` | Subtítulo (se ≠ título) |
| `queue.length - 1` (com faixa tocando) | Badge "em espera" no rodapé |
| `queue[0]` | Faixa em reprodução — bloco "Tocando agora" |
| `queue.slice(1)` | Lista numerada de espera na UI |

---

## Fluxo atual

```javascript
handlePlay(track)  // clique na lista / tecla Tocar CD na faixa
  → player livre (nada tocando e fila vazia):
      POST /maquinas/tocadas/ + debita 1 crédito e toca na hora
      (fila[0] com `playbackStarted: true`)
  → player ocupado (ou fila com itens aguardando):
      delega para handleAddToQueue — a faixa entra no FINAL da fila
      de espera; nunca substitui a faixa em reprodução

handleAddToQueue(track)  // tecla "fila" / botão na lista / seleção com player ocupado
  → botão sempre clicável; exige saldo ≥ 1 × CREDITS_PER_SONG
  → se insuficiente: mensagem "Créditos insuficientes" no header (sem adicionar)
  → debita 1 crédito e acrescenta ao final da fila; destaca o painel da fila (2 s)
  → player livre: a faixa entra como atual na hora (POST tocadas, sem novo débito)

handlePlayNext()  // fim da faixa, botão próximo ou tecla "pular"
  → remove fila[0] (faixa que acabou), casando `queueEntryId` ou `id`/`key` com `currentSong` (`queueItemsMatch`)
  → se ainda houver itens: toca novo fila[0] (POST tocadas, sem novo débito de crédito local)
  → senão: para o player

**Importante:** na primeira faixa escolhida com player livre (`playTrack` sem `fromQueue`), o objeto enviado ao player **e** `fila[0]` compartilham o mesmo `queueEntryId` — evita repetir a primeira música ao avançar.

**Créditos:** itens já na fila foram pagos ao enfileirar. Tocar `fila[0]` com `fromQueue: true` **não** exige saldo atual. O aviso "Créditos insuficientes" no header refere-se a **nova** seleção/enfileiramento — não bloqueia a reprodução da fila pendente.

// Ao religar a máquina (boot do app com token válido)
  → restaura fila completa do localStorage (faixa tocando permanece em fila[0])
  → aguarda `<audio>` pronto e tenta tocar fila[0] (retry a cada 2s até iniciar ou a fila esvaziar)
  → evento `online` do navegador dispara nova tentativa se a fila ficou parada sem rede
  → se `playbackStarted`, só áudio; senão POST tocadas (**sem novo débito** — crédito já foi na fila)
  → não remove itens da fila no boot

// Fila com itens mas player parado (ex.: POST /tocadas/ falhou offline)
  → novas adições com player livre tentam tocar **fila[0]** (não só a faixa nova), sem cobrar de novo
```

---

## Endpoints futuros (não implementados no backend)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| `GET` | `/api/v1/maquinas/fila/` | Consultar fila |
| `POST` | `/api/v1/maquinas/fila/` | Adicionar à fila |
| `DELETE` | `/api/v1/maquinas/fila/{id}/` | Remover item |

Quando disponíveis, o front deve substituir o `useState` local por sincronização com a API.

---

## Tecla "fila"

Ação configurável no backend (`acao: "fila"`). Destaca o painel da fila por 2 segundos (borda ciano).

## Pendências

- [ ] Definir se fila é por máquina ou por estabelecimento
- [ ] Endpoints de fila no backend
- [ ] Remover item da fila pela UI
