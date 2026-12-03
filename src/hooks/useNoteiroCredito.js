import { useCallback, useEffect, useRef } from 'react';
import {
  NOTEIRO_PULSE_GAP_MS,
  noteiroEventMatches,
} from '../lib/noteiroCredito';

/**
 * Noteiro (R$ 1 por pulso na tecla configurada, padrão Z).
 * Agrupa pulsos em janelas de 1,2 s; ao fechar, chama onFechamento(pulsos).
 */
export function useNoteiroCredito({ teclas = [], enabled = true, onFechamento }) {
  const pulsosRef = useRef(0);
  const timerRef = useRef(null);
  const onFechamentoRef = useRef(onFechamento);
  onFechamentoRef.current = onFechamento;

  const fecharInsercao = useCallback(() => {
    timerRef.current = null;
    const pulsos = pulsosRef.current;
    pulsosRef.current = 0;
    if (pulsos > 0) {
      onFechamentoRef.current?.(pulsos);
    }
  }, []);

  const reiniciarTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(fecharInsercao, NOTEIRO_PULSE_GAP_MS);
  }, [fecharInsercao]);

  useEffect(() => {
    if (!enabled) return undefined;

    const handleKeyDown = (event) => {
      if (!noteiroEventMatches(event, teclas)) return;

      event.preventDefault();
      event.stopImmediatePropagation();

      pulsosRef.current += 1;
      reiniciarTimer();
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [enabled, teclas, reiniciarTimer]);

  useEffect(() => {
    if (!enabled) {
      pulsosRef.current = 0;
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }
  }, [enabled]);
}