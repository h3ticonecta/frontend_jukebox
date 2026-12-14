import { useCallback, useEffect, useRef, useState } from 'react';
import { CREDITS_PER_SONG } from './api/config';
import { registrarCredito, registrarMusicaTocada } from './api/maquinas';
import {
  PIX_CREDITOS_PADRAO,
  PIX_CREDITOS_SETTLE_MS,
  buildValorCreditosMap,
  delay,
  fetchPixCreditoOpcoes,
  resolveCreditosConcedidos,
  sincronizarPix,
} from './api/pagamentos';
import { fetchRoletaMaquina } from './api/roleta';
import { addBillingEvent } from './lib/billing';
import { mensagemInsercaoCredito } from './lib/creditInsertMessage';
import {
  ROLETA_SESSION_MS,
  addRoletaGiros,
  getRoletaFaixasParticipantes,
  getRoletaGiros,
  hasRoletaBonusRecarga,
  mergeRoletaFaixas,
  normalizeRoletaConfig,
  resolveInsercaoRoleta,
  setRoletaBonusRecarga,
} from './lib/roleta';
import { useAuth } from './context/AuthContext';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useJukeboxKeyboard } from './hooks/useJukeboxKeyboard';
import { useNoteiroCredito } from './hooks/useNoteiroCredito';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useLibrary } from './hooks/useLibrary';
import { useVolumeShortcuts } from './hooks/useVolumeShortcuts';
import { buildMusicaTocadaPayload, buildPlayerSubtitle } from './lib/library';
import {
  addCredits,
  deductCredits,
  ensureQueueEntryId,
  flushCreditsPersistence,
  flushPlaybackPersistence,
  getCreditsBalance,
  getPersistedQueue,
  hydrateCreditsBalance,
  hydrateSessionQueue,
  requestCreditsStoragePersist,
  promoteQueueItemToFront,
  queueItemsMatch,
  removeFirstQueueMatch,
  setSessionCurrentSong,
  setSessionQueue,
  setCreditsBalance,
} from './lib/storage';
import { mapUserFacingApiError, normalizeErrorMessage } from './lib/apiErrors';
import {
  criarBufferInsercaoAgregada,
  deveAgregarInsercaoFisica,
} from './lib/insercaoFisicaAgregada';
import {
  creditosNoteiroAposRegistro,
  creditosNoteiroFechamento,
} from './lib/noteiroCredito';
import { syncQueueMediaCache } from './lib/queueMediaCache';
import MachineLoginCard from './components/auth/MachineLoginCard';
import AdminPage from './components/admin/AdminPage';
import AlbumBrowser from './components/jukebox/AlbumBrowser';
import BillingModal from './components/jukebox/BillingModal';
import PixModal from './components/jukebox/PixModal';
import GenreCarousel from './components/jukebox/GenreCarousel';
import JukeboxHeader from './components/jukebox/JukeboxHeader';
import JukeboxShell from './components/jukebox/JukeboxShell';
import PlayerBar from './components/jukebox/PlayerBar';
import SongSidePanel from './components/jukebox/SongSidePanel';
import PrefetchBanner from './components/jukebox/PrefetchBanner';
import RoletaFab from './components/jukebox/RoletaFab';
import RoletaModal from './components/jukebox/RoletaModal';
import SyncBanner from './components/jukebox/SyncBanner';
import VideoStage from './components/jukebox/VideoStage';
import VolumePopup from './components/jukebox/VolumePopup';
import WaitQueuePanel from './components/jukebox/WaitQueuePanel';
import CreditToast from './components/shared/CreditToast';

function JukeboxApp() {
  const { token, machine, teclas, refreshConfig, logout } = useAuth();
  const library = useLibrary(token);

  const [queue, setQueue] = useState(() => getPersistedQueue());
  const [queueReady, setQueueReady] = useState(false);
  const [credits, setCredits] = useState(() => getCreditsBalance());
  const [actionError, setActionError] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [keysPanelOpen, setKeysPanelOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const [pixOpen, setPixOpen] = useState(false);
  const [highlightQueue, setHighlightQueue] = useState(false);
  const [creditToastVisible, setCreditToastVisible] = useState(false);
  const [creditToastMessage, setCreditToastMessage] = useState(undefined);
  const [volumePopupVisible, setVolumePopupVisible] = useState(false);
  const [roletaConfig, setRoletaConfig] = useState(null);
  const [roletaGiros, setRoletaGiros] = useState(() => getRoletaGiros());
  const [roletaOpen, setRoletaOpen] = useState(false);

  const queueRef = useRef(queue);
  const tracksRef = useRef(library.tracks);
  const creditToastTimerRef = useRef(null);
  const volumePopupTimerRef = useRef(null);
  const audioRefHolder = useRef(null);
  const resumeQueuePlaybackRef = useRef(null);
  const roletaConfigRef = useRef(null);
  const roletaSessionRef = useRef({ total: 0, girosGranted: 0, timer: null });
  const creditosTabelaRef = useRef(buildValorCreditosMap(PIX_CREDITOS_PADRAO));
  const creditosTabelaReadyRef = useRef(null);
  const pixCreditoProcessadosRef = useRef(new Set());
  const insercaoAgregadaRef = useRef(null);
  const pixModalRef = useRef(null);
  queueRef.current = queue;
  tracksRef.current = library.tracks;

  const commitQueue = useCallback((updater) => {
    setQueue((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setSessionQueue(next);
      return next;
    });
  }, []);

  // Boot / reinício: restaura saldo do localStorage + IndexedDB (por máquina).
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    void hydrateCreditsBalance().then((balance) => {
      if (!cancelled) setCredits(balance);
    });
    return () => {
      cancelled = true;
    };
  }, [token, machine?.id, machine?.usuario]);

  useEffect(() => {
    if (!token) {
      setQueueReady(false);
      return undefined;
    }
    let cancelled = false;
    setQueueReady(false);
    void hydrateSessionQueue().then((restored) => {
      if (cancelled) return;
      if (Array.isArray(restored)) {
        setQueue(restored);
      }
      setQueueReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [token, machine?.id, machine?.usuario]);

  useEffect(() => {
    if (!token) return undefined;
    requestCreditsStoragePersist();
    const flush = () => {
      flushCreditsPersistence();
      flushPlaybackPersistence();
    };
    window.addEventListener('beforeunload', flush);
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);
    const intervalId = window.setInterval(flush, 15000);
    return () => {
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onHide);
      window.clearInterval(intervalId);
    };
  }, [token]);

  const playFromPlaylist = useCallback(async (track) => {
    if (!track) {
      audioRefHolder.current?.clearCurrentSong();
      return false;
    }

    const album = library.selectedAlbum || library.selectedGenre;
    const player = audioRefHolder.current;
    if (!player?.play) return false;

    return player.play({
      ...track,
      cover: track.cover || track.cover_url || album?.cover || null,
    });
  }, [library.selectedAlbum, library.selectedGenre]);

  const markPlayingInQueue = useCallback((track) => {
    commitQueue((prev) => promoteQueueItemToFront(prev, track));
  }, [commitQueue]);

  const playTrack = useCallback(
    async (track, { fromQueue = false, resume = false } = {}) => {
      const resolvedTrack = library.refreshTrackFromCatalog(track);
      if (!token || !resolvedTrack?.media_url) return false;

      if (!fromQueue && !resume && getCreditsBalance() < CREDITS_PER_SONG) {
        setActionError('Créditos insuficientes');
        return false;
      }

      setActionError(null);
      const album = library.selectedAlbum || library.selectedGenre;
      const song = {
        ...resolvedTrack,
        cover:
          resolvedTrack.cover ||
          resolvedTrack.cover_url ||
          album?.cover ||
          null,
      };

      if (resume) {
        const started = await playFromPlaylist(song);
        if (!started) return false;
        markPlayingInQueue(song);
        return true;
      }

      try {
        const tocadaPayload = buildMusicaTocadaPayload(song, {
          album: library.selectedAlbum,
          genre: library.selectedGenre,
        });
        if (!tocadaPayload.musica_key) {
          setActionError('Faixa sem chave no catálogo — não foi possível registrar a tocada.');
          return false;
        }
        if (!tocadaPayload.media_url) {
          setActionError('Faixa sem URL de áudio.');
          return false;
        }

        await registrarMusicaTocada(token, tocadaPayload);

        if (!fromQueue) {
          const nextCredits = deductCredits(CREDITS_PER_SONG);
          setCredits(nextCredits);
        }

        const queueEntry = fromQueue
          ? song
          : { ...ensureQueueEntryId(song, 0), playbackStarted: true };
        const started = await playFromPlaylist(queueEntry);
        if (!started) return false;
        if (fromQueue) {
          markPlayingInQueue(queueEntry);
        } else {
          // Reprodução direta pela lista: substitui a fila — não tocar as próximas faixas do álbum.
          commitQueue([queueEntry]);
        }
        return true;
      } catch (err) {
        setActionError(mapUserFacingApiError(err, 'Erro ao registrar música tocada'));
        return false;
      }
    },
    [
      token,
      library.selectedAlbum,
      library.selectedGenre,
      library.refreshTrackFromCatalog,
      playFromPlaylist,
      markPlayingInQueue,
    ]
  );

  const resumeQueuePlayback = useCallback(async () => {
    const pendingQueue = queueRef.current.map((item) => library.refreshTrackFromCatalog(item));
    if (pendingQueue.length === 0) return false;
    const player = audioRefHolder.current;
    if (player?.isPlaying) return true;
    if (player?.currentSong && (player.currentTime ?? 0) > 1) return true;

    const nextTrack = library.refreshTrackFromCatalog(pendingQueue[0]);
    if (nextTrack.playbackStarted) {
      return playTrack(nextTrack, { resume: true });
    }

    return playTrack(nextTrack, { fromQueue: true });
  }, [library.refreshTrackFromCatalog, playTrack]);

  resumeQueuePlaybackRef.current = resumeQueuePlayback;

  const handlePlayNext = useCallback(async () => {
    const player = audioRefHolder.current;
    const current = player?.currentSong;
    if (!current) return;

    const waiting = queueRef.current;
    const rest =
      waiting.length > 0 && queueItemsMatch(waiting[0], current)
        ? waiting.slice(1)
        : removeFirstQueueMatch(waiting, current);

    commitQueue(rest);

    if (rest.length === 0) {
      player.clearCurrentSong();
      return;
    }

    const played = await playTrack(rest[0], { fromQueue: true });
    if (!played) {
      player.clearCurrentSong();
    }
  }, [playTrack, commitQueue]);

  const handleMediaError = useCallback(async () => {
    setActionError('Não foi possível carregar o áudio. Avançando para a próxima faixa.');
    const waiting = queueRef.current;
    const rest = waiting.length > 0 ? waiting.slice(1) : [];
    commitQueue(rest);
    audioRefHolder.current?.clearCurrentSong();
    if (rest.length === 0) return;
    const played = await playTrack(rest[0], { fromQueue: true });
    if (!played) {
      audioRefHolder.current?.clearCurrentSong();
    }
  }, [playTrack, commitQueue]);

  const audio = useAudioPlayer({
    onEnded: handlePlayNext,
    onMediaError: handleMediaError,
    onDurationKnown: (song, duration_seconds) => {
      library.patchTrackDuration(song.id, Math.floor(duration_seconds));
    },
  });
  audioRefHolder.current = audio;

  // Popup de volume: exibe a cada mudança (tecla vol, legado ou slider)
  // e esconde automaticamente após breve intervalo sem alterações.
  const lastVolumeRef = useRef(audio.volume);
  useEffect(() => {
    if (lastVolumeRef.current === audio.volume) return undefined;
    lastVolumeRef.current = audio.volume;

    setVolumePopupVisible(true);
    if (volumePopupTimerRef.current) window.clearTimeout(volumePopupTimerRef.current);
    volumePopupTimerRef.current = window.setTimeout(() => {
      setVolumePopupVisible(false);
      volumePopupTimerRef.current = null;
    }, 1600);

    return () => {
      if (volumePopupTimerRef.current) {
        window.clearTimeout(volumePopupTimerRef.current);
        volumePopupTimerRef.current = null;
      }
    };
  }, [audio.volume]);

  useEffect(() => {
    const upcoming = audio.currentSong ? queue.slice(1) : queue;
    syncQueueMediaCache({
      currentSong: audio.currentSong,
      queue: upcoming,
    });
  }, [queue, audio.currentSong]);

  useEffect(() => {
    setSessionCurrentSong(audio.currentSong);
  }, [audio.currentSong]);

  useEffect(() => {
    const needsAutoResume =
      !audio.currentSong || (!audio.isPlaying && audio.currentTime < 0.5);
    if (!token || !queueReady || !audio.isAudioReady || queue.length === 0 || !needsAutoResume) {
      return undefined;
    }

    let cancelled = false;
    let retryTimer = null;

    const tryResume = async () => {
      if (cancelled) return;
      const player = audioRefHolder.current;
      if (player?.isPlaying) return;
      if (player?.currentSong && (player.currentTime ?? 0) > 1) return;

      const started = await resumeQueuePlaybackRef.current?.();
      if (started || cancelled) return;

      retryTimer = window.setTimeout(tryResume, 2000);
    };

    tryResume();

    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [
    token,
    queueReady,
    audio.isAudioReady,
    queue.length,
    audio.currentSong,
    audio.isPlaying,
    audio.currentTime,
  ]);

  useEffect(() => {
    const onOnline = () => {
      if (!token || !queueRef.current.length) return;
      const player = audioRefHolder.current;
      if (player?.isPlaying) return;
      if (player?.currentSong && (player.currentTime ?? 0) > 1) return;
      resumeQueuePlaybackRef.current?.();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [token]);

  const handleSkip = useCallback(() => {
    handlePlayNext();
  }, [handlePlayNext]);

  const handlePlayPrevious = useCallback(() => {
    const player = audioRefHolder.current;
    if (!player?.currentSong) return;

    if (player.currentTime > 3) {
      player.seek(0);
      return;
    }

    const tracks = tracksRef.current;
    const currentIndex = tracks.findIndex((track) => track.id === player.currentSong.id);
    if (currentIndex > 0) {
      playFromPlaylist(tracks[currentIndex - 1]);
    } else {
      player.seek(0);
    }
  }, [playFromPlaylist]);

  const showCreditToast = useCallback((message) => {
    setCreditToastMessage(message);
    setCreditToastVisible(true);
    if (creditToastTimerRef.current) {
      window.clearTimeout(creditToastTimerRef.current);
    }
    creditToastTimerRef.current = window.setTimeout(() => {
      setCreditToastVisible(false);
      creditToastTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (creditToastTimerRef.current) {
        window.clearTimeout(creditToastTimerRef.current);
      }
      if (roletaSessionRef.current.timer) {
        window.clearTimeout(roletaSessionRef.current.timer);
      }
    };
  }, []);

  // Contrato 12 — config da roleta da máquina (falha silenciosa = roleta desligada)
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    fetchRoletaMaquina(token)
      .then((data) => {
        if (cancelled) return;
        const cfg = normalizeRoletaConfig(data);
        roletaConfigRef.current = cfg;
        setRoletaConfig(cfg);
        // Giros pendentes de uma sessão anterior reabrem a roleta no boot
        if (cfg?.ativada && getRoletaGiros() > 0) {
          setRoletaOpen(true);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token]);

  const refreshCreditosTabela = useCallback(() => {
    if (!token) return Promise.resolve();
    if (!creditosTabelaReadyRef.current) {
      creditosTabelaReadyRef.current = (async () => {
        try {
          const opcoes = await fetchPixCreditoOpcoes(token);
          const map = buildValorCreditosMap(opcoes);
          creditosTabelaRef.current = map;
        } catch {
          const map = buildValorCreditosMap(PIX_CREDITOS_PADRAO);
          creditosTabelaRef.current = map;
        }
      })();
    }
    return creditosTabelaReadyRef.current;
  }, [token]);

  useEffect(() => {
    creditosTabelaReadyRef.current = null;
    void refreshCreditosTabela();
  }, [refreshCreditosTabela]);

  const refreshRoletaConfig = useCallback(async () => {
    if (!token) return;
    try {
      const data = await fetchRoletaMaquina(token);
      const cfg = normalizeRoletaConfig(data);
      roletaConfigRef.current = cfg;
      setRoletaConfig(cfg);
    } catch {
      // Mantém a config anterior
    }
  }, [token]);

  const openRoleta = useCallback(() => {
    void refreshRoletaConfig();
    setRoletaOpen(true);
  }, [refreshRoletaConfig]);

  const applyRoletaInsercao = useCallback((total) => {
    const premio = resolveInsercaoRoleta(roletaConfigRef.current, total);
    if (!premio || premio.giros <= 0) return;

    const session = roletaSessionRef.current;
    const delta = premio.giros - (session.girosGranted || 0);
    if (delta > 0) {
      mergeRoletaFaixas(premio.faixasParticipantes);
      setRoletaGiros(addRoletaGiros(delta));
      session.girosGranted = premio.giros;
    }
    openRoleta();
  }, [openRoleta]);

  // Idle da sessão: bônus 50% da recarga + zera o acumulado (giros já foram
  // concedidos no pulso que atingiu o mínimo / a faixa).
  const closeRoletaSession = useCallback(() => {
    const session = roletaSessionRef.current;
    session.timer = null;
    const total = session.total;
    session.total = 0;
    session.girosGranted = 0;
    if (!total) return;

    if (hasRoletaBonusRecarga()) {
      setRoletaBonusRecarga(false);
      const extra = Math.floor(total * 0.5);
      if (extra > 0) {
        const next = addCredits(extra);
        setCredits(next);
        showCreditToast(`Bônus +50%: +${extra} créditos`);
      }
    }
  }, [showCreditToast]);

  const applyInsertedAmount = useCallback(
    async (quantidade, { valorInserido, origem = 'moeda' } = {}) => {
      const qtd = Math.max(0, Math.round(Number(quantidade) || 0));
      if (!qtd) return;
      const valorPago = Number(valorInserido);
      const totalSessao = Number.isFinite(valorPago) && valorPago > 0 ? valorPago : qtd;

      const next = addCredits(qtd);
      setCredits(next);
      addBillingEvent({ type: 'credito', valor: totalSessao, creditos: qtd, origem });

      const toastMsg = mensagemInsercaoCredito(qtd, { valorInserido: valorPago, origem });
      if (toastMsg) showCreditToast(toastMsg);

      if (!roletaConfigRef.current && token) {
        try {
          const data = await fetchRoletaMaquina(token);
          const cfg = normalizeRoletaConfig(data);
          roletaConfigRef.current = cfg;
          setRoletaConfig(cfg);
        } catch {
          // Sem config = roleta desligada neste ciclo
        }
      }

      const session = roletaSessionRef.current;
      session.total += totalSessao;
      applyRoletaInsercao(session.total);
      if (session.timer) window.clearTimeout(session.timer);
      session.timer = window.setTimeout(closeRoletaSession, ROLETA_SESSION_MS);
    },
    [token, showCreditToast, closeRoletaSession, applyRoletaInsercao]
  );

  const registrarInsercaoFisicaCore = useCallback(
    async (valor, origem = 'moeda') => {
      const valorNum = Number(Number(valor).toFixed(2));
      if (!token || valorNum <= 0) return;
      setActionError(null);
      try {
        await refreshCreditosTabela();
        const data = await registrarCredito(token, { valor: valorNum, origem });
        const qtd = resolveCreditosConcedidos(data, {
          valorReais: valorNum,
          tabelaPorValor: creditosTabelaRef.current,
          fallback: data?.quantidade_creditos,
        });
        if (!qtd) {
          setActionError(
            'Créditos não definidos para este valor. Atualize a tabela no Django/admin e tente de novo.'
          );
          return;
        }
        await applyInsertedAmount(qtd, { valorInserido: valorNum, origem });
      } catch (err) {
        setActionError(mapUserFacingApiError(err, 'Erro ao registrar crédito'));
      }
    },
    [token, applyInsertedAmount, refreshCreditosTabela]
  );

  useEffect(() => {
    insercaoAgregadaRef.current = criarBufferInsercaoAgregada((total, origem) => {
      void registrarInsercaoFisicaCore(total, origem);
    });
    return () => {
      insercaoAgregadaRef.current?.cancelar();
      insercaoAgregadaRef.current = null;
    };
  }, [registrarInsercaoFisicaCore]);

  const registrarInsercaoFisica = useCallback(
    (valor, origem = 'moeda') => {
      if (deveAgregarInsercaoFisica(origem)) {
        insercaoAgregadaRef.current?.enfileirar(valor, origem);
        return;
      }
      void registrarInsercaoFisicaCore(valor, origem);
    },
    [registrarInsercaoFisicaCore]
  );

  const handleInsertCredit = useCallback(() => {
    void registrarInsercaoFisicaCore(1, 'moeda');
  }, [registrarInsercaoFisicaCore]);

  useEffect(() => {
    window.jukeboxRegistrarCredito = (valor, origem = 'moeda') => {
      registrarInsercaoFisica(valor, origem);
    };
    return () => {
      delete window.jukeboxRegistrarCredito;
    };
  }, [registrarInsercaoFisica]);

  const handleNoteiroFechamento = useCallback(
    async (pulsos) => {
      if (!token || pulsos <= 0) return;
      await refreshCreditosTabela();
      const valorReais = Math.max(0, Math.round(Number(pulsos) || 0));
      const previa = creditosNoteiroFechamento(pulsos, creditosTabelaRef.current);
      if (previa.credits <= 0) {
        setActionError(
          `Noteiro: cadastre R$ ${valorReais},00 em Pagamentos → créditos (configuração) no Django.`
        );
        return;
      }
      setActionError(null);
      let data;
      try {
        data = await registrarCredito(token, { valor: valorReais, origem: 'nota' });
      } catch (err) {
        setActionError(mapUserFacingApiError(err, 'Erro ao registrar inserção do noteiro'));
        return;
      }

      const credits = creditosNoteiroAposRegistro(data, valorReais, creditosTabelaRef.current);
      if (credits <= 0) {
        setActionError(
          'Noteiro: backend não retornou créditos para este valor. Revise a configuração no Django.'
        );
        return;
      }

      await applyInsertedAmount(credits, { valorInserido: valorReais, origem: 'nota' });
    },
    [token, refreshCreditosTabela, applyInsertedAmount]
  );

  useNoteiroCredito({
    teclas,
    enabled: Boolean(token),
    onFechamento: handleNoteiroFechamento,
  });

  const handlePixApproved = useCallback(
    async (cobranca) => {
      const cobrancaId = cobranca?.id;
      if (cobrancaId != null && pixCreditoProcessadosRef.current.has(cobrancaId)) return;

      await refreshCreditosTabela();
      await delay(PIX_CREDITOS_SETTLE_MS);

      let payload = cobranca;
      if (cobrancaId != null && token) {
        try {
          payload = await sincronizarPix(token, cobrancaId);
        } catch {
          // Mantém resposta do poll se a sincronização falhar
        }
      }

      const valor = Number(payload?.valor_numero ?? payload?.valor) || 0;
      const qtd = resolveCreditosConcedidos(payload, {
        valorReais: valor,
        tabelaPorValor: creditosTabelaRef.current,
        fallback: payload?.quantidade_creditos ?? payload?.creditos_concedidos,
      });
      if (!qtd) {
        setActionError(
          'PIX aprovado, mas os créditos não foram calculados. Confira a tabela no admin e tente sincronizar de novo.'
        );
        return;
      }

      if (cobrancaId != null) pixCreditoProcessadosRef.current.add(cobrancaId);
      applyInsertedAmount(qtd, { valorInserido: valor || qtd, origem: 'pix' });
    },
    [applyInsertedAmount, refreshCreditosTabela, token]
  );

  const openPixModal = useCallback(() => {
    void refreshCreditosTabela();
    setPixOpen(true);
  }, [refreshCreditosTabela]);

  const handleRoletaConsumeGiro = useCallback(() => {
    setRoletaGiros(addRoletaGiros(-1));
  }, []);

  const handleRoletaRefundGiro = useCallback(() => {
    setRoletaGiros(addRoletaGiros(1));
  }, []);

  // Prêmio de músicas grátis = créditos locais (1 música = 1 crédito);
  // não é venda — não gera POST /creditos/ nem evento de faturamento.
  const handleRoletaPrizeMusicas = useCallback((musicas) => {
    if (!musicas || musicas <= 0) return;
    setCredits(addCredits(musicas));
  }, []);

  const handleRoletaPrizeBonus = useCallback(() => {
    setRoletaBonusRecarga(true);
  }, []);

  const handleAddToQueue = useCallback(
    (track) => {
      if (!token || !track?.media_url) return;

      if (getCreditsBalance() < CREDITS_PER_SONG) {
        setActionError('Créditos insuficientes');
        return;
      }

      setActionError(null);
      const nextCredits = deductCredits(CREDITS_PER_SONG);
      setCredits(nextCredits);

      const album = library.selectedAlbum || library.selectedGenre;
      const queuedTrack = ensureQueueEntryId(
        {
          ...track,
          cover: track.cover_url || album?.cover || null,
        },
        queueRef.current.length
      );
      let playTarget = null;
      commitQueue((prev) => {
        const next = [...prev, queuedTrack];
        if (!audioRefHolder.current?.currentSong) {
          playTarget = prev.length > 0 ? prev[0] : queuedTrack;
        }
        return next;
      });
      setHighlightQueue(true);

      // Player livre: toca o 1º da fila (itens já pagos); senão a faixa recém-adicionada.
      if (playTarget) {
        const options = playTarget.playbackStarted ? { resume: true } : { fromQueue: true };
        playTrack(playTarget, options);
      }
    },
    [token, library.selectedAlbum, library.selectedGenre, playTrack, commitQueue]
  );

  const handlePlay = useCallback(
    async (track) => {
      if (!token || !track) return;

      // Jukebox clássico: com música tocando (ou itens pagos aguardando),
      // nova seleção entra na fila de espera — nunca substitui a faixa atual.
      if (audioRefHolder.current?.currentSong || queueRef.current.length > 0) {
        handleAddToQueue(track);
        return;
      }

      await playTrack(track);
    },
    [token, playTrack, handleAddToQueue]
  );

  const handlePlayCd = useCallback(async () => {
    const tracks = library.tracks;
    if (!tracks.length || !token) return;

    const track = library.selectedTrack || tracks[0];
    if (!track) return;

    setActionError(null);
    await handlePlay(track);
  }, [library.tracks, library.selectedTrack, token, handlePlay]);

  const handleCancel = useCallback(() => {
    setKeysPanelOpen(false);
    setBillingOpen(false);
    setPixOpen(false);
    setRoletaOpen(false);
    setActionError(null);
    library.clearConnectivityError();
  }, [library]);

  const keyboard = useJukeboxKeyboard({
    library,
    onAddToQueue: handleAddToQueue,
    onHighlightQueue: () => setHighlightQueue(true),
    onHits: () => document.getElementById('hits-section')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
    onCredit: handleInsertCredit,
    onSkip: handleSkip,
    onVolume: (delta) => audio.adjustVolume(delta),
    onCancel: handleCancel,
    onPlayCd: handlePlayCd,
    onOpenPix: openPixModal,
  });

  const handleMachineAction = useCallback(
    (acao) => {
      if (pixOpen && pixModalRef.current?.handleAction?.(acao)) return;
      keyboard.handleKeyboardAction(acao);
    },
    [pixOpen, keyboard.handleKeyboardAction]
  );

  useKeyboardShortcuts({
    teclas,
    onAction: handleMachineAction,
  });

  useVolumeShortcuts({
    teclas,
    onStep: (delta) => audio.adjustVolume(delta),
  });

  useEffect(() => {
    if (!highlightQueue) return undefined;
    const timer = window.setTimeout(() => setHighlightQueue(false), 2000);
    return () => window.clearTimeout(timer);
  }, [highlightQueue]);

  const handleToggleKeysPanel = useCallback(
    async (open) => {
      const nextOpen = typeof open === 'boolean' ? open : !keysPanelOpen;
      if (nextOpen) {
        await refreshConfig({ force: true });
      }
      setKeysPanelOpen(nextOpen);
    },
    [keysPanelOpen, refreshConfig]
  );

  const handleSyncLibrary = useCallback(async () => {
    setIsSyncing(true);
    try {
      await library.refreshLibrary();
    } finally {
      setIsSyncing(false);
    }
  }, [library]);

  const headerError = normalizeErrorMessage(actionError || library.error);
  const waitingQueue = audio.currentSong ? queue.slice(1) : queue;

  return (
    <>
      <JukeboxShell
        header={
          <>
            <JukeboxHeader
              isPlaying={audio.isPlaying}
              isSyncing={isSyncing || library.isLoading}
              isPrefetching={library.isPrefetching}
              isRegistered={Boolean(token)}
              machineName={machine?.nome_jukebox}
              errorMessage={headerError}
              teclas={teclas}
              keysPanelOpen={keysPanelOpen}
              onOpenBilling={() => setBillingOpen(true)}
              onToggleKeysPanel={handleToggleKeysPanel}
              onSyncLibrary={handleSyncLibrary}
              onPrefetchCatalog={library.prefetchCatalog}
            />
            <PrefetchBanner progress={library.prefetchProgress} />
            <SyncBanner needsSync={library.needsSync} />
          </>
        }
        genreCarousel={
          <GenreCarousel
            genres={library.genres}
            selectedGenre={library.selectedGenre}
            focusedGenreId={keyboard.focusedGenreId}
            genresZoneFocused={keyboard.focusZone === 'genres'}
            onSelectGenre={(genre) => {
              library.selectGenre(genre);
              keyboard.setFocusZone('genres');
            }}
            isLoading={library.loading.genres}
          />
        }
        queuePanel={null}
        playerBar={
          <PlayerBar
            currentSong={audio.currentSong}
            subtitle={buildPlayerSubtitle(
              audio.currentSong,
              library.selectedAlbum || library.selectedGenre
            )}
            isPlaying={audio.isPlaying}
            currentTime={audio.currentTime}
            duration={audio.duration}
            volume={audio.volume}
            credits={credits}
            queueCount={waitingQueue.length}
            onTogglePlay={audio.togglePlay}
            onPrevious={handlePlayPrevious}
            onNext={handlePlayNext}
            onVolumeChange={audio.setVolume}
            onInsertCredit={handleInsertCredit}
            onOpenPix={openPixModal}
            pixFocused={keyboard.pixFocused && !pixOpen}
            onSeek={audio.seek}
          />
        }
      >
        <div className="flex flex-1 min-h-0 min-w-0 w-full">
          <AlbumBrowser
            albums={library.albums}
            albumsTotal={library.albumsFolderTotal}
            selectedAlbumId={library.selectedAlbum?.id}
            focusedAlbumId={keyboard.focusedAlbumId}
            onSelectAlbum={(album) => {
              library.selectAlbum(album);
              keyboard.setFocusZone('albums');
            }}
            isLoading={library.loading.albums}
          />
          <div className="jukebox-right-rail w-full md:w-auto">
            <SongSidePanel
              album={library.selectedAlbum || library.selectedGenre}
              tracks={library.tracks}
              playingTrackId={audio.currentSong?.id}
              focusedTrackId={keyboard.focusedTrackId}
              onPlay={(track) => {
                library.selectTrack(track);
                keyboard.setFocusZone('tracks');
                handlePlay(track);
              }}
              onAddToQueue={handleAddToQueue}
              isLoading={library.loading.tracks}
            />
            <WaitQueuePanel
              currentSong={audio.currentSong}
              isPlaying={audio.isPlaying}
              queue={waitingQueue}
              highlighted={highlightQueue}
            />
          </div>
        </div>
      </JukeboxShell>

      <CreditToast visible={creditToastVisible} message={creditToastMessage} />
      <VideoStage mediaRef={audio.audioRef} currentSong={audio.currentSong} />
      <VolumePopup volume={audio.volume} visible={volumePopupVisible} />
      {billingOpen && (
        <BillingModal
          token={token}
          machineName={machine?.nome_jukebox}
          onClose={() => setBillingOpen(false)}
        />
      )}
      {pixOpen && (
        <PixModal
          ref={pixModalRef}
          token={token}
          onApproved={handlePixApproved}
          onClose={() => setPixOpen(false)}
          onReLogin={() => {
            setPixOpen(false);
            logout();
          }}
        />
      )}
      {!roletaOpen && roletaConfig?.ativada && (
        <RoletaFab giros={roletaGiros} onClick={openRoleta} />
      )}
      {roletaOpen && roletaConfig?.ativada && (
        <RoletaModal
          config={roletaConfig}
          giros={roletaGiros}
          credits={credits}
          faixasParticipantes={getRoletaFaixasParticipantes()}
          onConsumeGiro={handleRoletaConsumeGiro}
          onRefundGiro={handleRoletaRefundGiro}
          onPrizeMusicas={handleRoletaPrizeMusicas}
          onPrizeBonus={handleRoletaPrizeBonus}
          onClose={() => setRoletaOpen(false)}
        />
      )}
    </>
  );
}

function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash);

  useEffect(() => {
    const handleHashChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  return hash;
}

function App() {
  const { isAuthenticated } = useAuth();
  const hash = useHashRoute();

  // Rota SPA do Painel Administrativo (contrato 11) — auth própria,
  // independente do login da máquina.
  if (hash.startsWith('#/admin')) {
    return <AdminPage />;
  }

  if (!isAuthenticated) {
    return <MachineLoginCard />;
  }

  return <JukeboxApp />;
}

export default App;
