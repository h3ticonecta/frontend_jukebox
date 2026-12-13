import { useEffect, useRef } from 'react';
import { eventMatchesTecla, resolveVolumeTecla } from '../lib/keyboard';
import { VOLUME_STEP_DELTA } from '../lib/storage';

function isTypingTarget(target) {
  if (!target) return false;
  const tag = target.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

/** Segurar a tecla de volume antes de começar a subir. */
const HOLD_START_MS = 300;
/** Intervalo entre cada +5% enquanto segurar. */
const HOLD_TICK_MS = 800;

/**
 * Tecla de volume (`vol` ou legado; na máquina pode estar em `P`).
 * - Toque curto (soltar antes de 0,3 s): −5%
 * - Segurar ≥ 0,3 s: +5% e +5% a cada 0,8 s até soltar
 * - Soltar após pressão longa: para o aumento, sem aplicar o toque curto (−5%)
 * - `event.repeat` do SO é ignorado (evita comandos duplicados)
 */
export function useVolumeShortcuts({ teclas = [], enabled = true, onStep }) {
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  useEffect(() => {
    const volumeKey = resolveVolumeTecla(teclas);
    if (!enabled || !volumeKey || !onStepRef.current) return undefined;

    let active = false;
    let holdEngaged = false;
    let holdTimer = null;
    let tickTimer = null;

    const stopHold = () => {
      if (holdTimer) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
      if (tickTimer) {
        window.clearInterval(tickTimer);
        tickTimer = null;
      }
    };

    const beginHoldIncrease = () => {
      holdEngaged = true;
      onStepRef.current?.(VOLUME_STEP_DELTA);
      tickTimer = window.setInterval(() => {
        onStepRef.current?.(VOLUME_STEP_DELTA);
      }, HOLD_TICK_MS);
    };

    const matches = (event) => eventMatchesTecla(event, volumeKey);

    const handleKeyDown = (event) => {
      if (isTypingTarget(event.target)) return;
      if (!matches(event)) return;

      if (event.repeat) {
        event.preventDefault();
        return;
      }

      if (active) return;
      active = true;
      holdEngaged = false;
      stopHold();

      event.preventDefault();

      holdTimer = window.setTimeout(() => {
        holdTimer = null;
        beginHoldIncrease();
      }, HOLD_START_MS);
    };

    const handleKeyUp = (event) => {
      if (!active) return;
      if (isTypingTarget(event.target)) return;
      if (!matches(event)) return;

      event.preventDefault();

      const wasHold = holdEngaged;
      stopHold();
      active = false;
      holdEngaged = false;

      if (wasHold) return;

      onStepRef.current?.(-VOLUME_STEP_DELTA);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      stopHold();
      active = false;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [teclas, enabled]);
}