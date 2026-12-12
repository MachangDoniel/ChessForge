import { useEffect, useRef, useState } from 'react';
import { AiCancelled, AiClient } from '../ai/client';
import { AI_LEVELS } from '../ai/difficulty';
import { FLAG_PROMO, moveExtra, moveFlags, moveFrom, moveFromUci, moveTo, moveToSan } from '../engine';
import { session, type SessionView } from '../state/session';
import { useSettings } from '../state/settings';
import { getVariant, isCustomVariant } from '../variants';

export interface MoveHint {
  readonly from: number;
  readonly to: number;
  readonly promotion: number;
  readonly san: string;
  /** Centipawns for the side to move. */
  readonly score: number;
  readonly depth: number;
}

/** Strongest level: no randomness, no blunders, so the suggestion is the engine's best move. */
const HINT_LEVEL = AI_LEVELS[AI_LEVELS.length - 1].level;

/**
 * Asks the engine for the best move whenever it is a human's turn in a local game
 * (vs bot or Pass & Play). Uses its own worker so it never disturbs the opponent bot.
 */
export function useMoveHint(view: SessionView, enabled: boolean): { hint: MoveHint | null; thinking: boolean } {
  const client = useRef<AiClient | null>(null);
  const [hint, setHint] = useState<MoveHint | null>(null);
  const [thinking, setThinking] = useState(false);

  const { config, phase, reviewPly, aiThinking, history, gameId } = view;
  const humanTurn = config.opponent === 'local' || view.turn === config.humanColor;
  const active = enabled && phase === 'playing' && reviewPly === null && !aiThinking && humanTurn;
  const ply = history.length;
  const depth = useSettings((s) => s.hintDepth);
  const timeMs = useSettings((s) => s.hintTimeMs);

  useEffect(() => {
    setHint(null);
    const s = session();
    if (!active || !s) return;
    client.current ??= new AiClient();
    const ai = client.current;
    let stale = false;
    setThinking(true);
    const game = s.game;
    ai.think({
      variantId: config.variantId,
      customVariant: isCustomVariant(config.variantId) ? getVariant(config.variantId) : undefined,
      startFen: game.startFen,
      moves: game.uciHistory,
      level: HINT_LEVEL,
      maxDepth: depth,
      timeMs,
    }).then((res) => {
      if (stale) return;
      const pos = game.positionCopy();
      const legal = game.legalMoves();
      const m = moveFromUci(pos, res.uci, legal);
      if (m === null) return;
      setHint({
        from: moveFrom(m), to: moveTo(m),
        promotion: moveFlags(m) & FLAG_PROMO ? moveExtra(m) : 0,
        san: moveToSan(pos, m, legal), score: res.score, depth: res.depth,
      });
    }).catch((e) => {
      if (!(e instanceof AiCancelled)) console.error(e);
    }).finally(() => {
      if (!stale) setThinking(false);
    });
    return () => {
      stale = true;
      ai.cancel();
      setThinking(false);
    };
  }, [active, ply, gameId, config.variantId, depth, timeMs]);

  useEffect(() => () => client.current?.dispose(), []);

  return { hint: active ? hint : null, thinking: active && thinking };
}
