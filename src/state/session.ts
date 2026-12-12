import { create } from 'zustand';
import { AiCancelled, AiClient } from '../ai/client';
import { getAiLevel } from '../ai/difficulty';
import { haptic, play as playSound } from '../audio/sounds';
import { ChessClock, TIME_CONTROL_PRESETS, type ClockSnapshot, type TimeControl } from '../clock/chessClock';
import {
  Game, Position, moveFromUci, timeoutResult, type Color, type GameResult, type Move, type MoveRecord,
  type CompiledVariant,
} from '../engine';
import type { GameSummary, Outcome, Reward } from '../progression/progression';
import { getCompiledVariant, getVariant, isCustomVariant } from '../variants';
import { useProfile } from './profile';
import { useSettings } from './settings';
import { load, remove, save } from './storage';

export interface GameConfig {
  readonly variantId: string;
  readonly opponent: 'ai' | 'local';
  readonly aiLevel: number;
  /** The human's colour in AI games ('random' is resolved before the game starts). */
  readonly humanColor: Color;
  readonly timeControlId: string;
}

export type Phase = 'playing' | 'paused' | 'over';

export interface AnimationHint {
  readonly from: number;
  readonly to: number;
}

export interface SessionView {
  readonly config: GameConfig;
  /**
   * The compiled rules this game is actually played with. Screens must render with this (not a
   * fresh lookup by id): a custom game can be edited and re-saved while a game of it is running.
   */
  readonly cv: CompiledVariant;
  readonly gameId: number;
  /** Board being displayed (live position, or a past one while reviewing). */
  readonly board: Int8Array;
  readonly turn: Color;
  readonly lastMove: AnimationHint | null;
  readonly checkSquare: number | null;
  readonly history: readonly MoveRecord[];
  readonly redoCount: number;
  readonly reviewPly: number | null;
  readonly phase: Phase;
  readonly result: GameResult | null;
  readonly aiThinking: boolean;
  /** Colour that offered a draw (local games), awaiting an answer. */
  readonly drawOffer: Color | null;
  readonly drawDeclinedAtPly: number | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly takebacks: number;
  /** Increments on every board change; with `animate` tells the board which pieces travelled. */
  readonly seq: number;
  readonly animate: readonly AnimationHint[];
  readonly timed: boolean;
  readonly reward: Reward | null;
  readonly toast: { id: number; text: string; icon?: string } | null;
}

interface SessionStore {
  view: SessionView | null;
  savedGame: SavedGame | null;
}

interface SavedGame {
  config: GameConfig;
  startFen: string;
  moves: string[];
  clock: ClockSnapshot | null;
  clockSnaps: (ClockSnapshot | null)[];
  takebacks: number;
  savedAt: number;
}

const SAVE_KEY = 'chessforge.savedGame.v1';

export const useSession = create<SessionStore>(() => ({
  view: null,
  savedGame: load<SavedGame | null>(SAVE_KEY, null),
}));

export const timeControlOf = (id: string): TimeControl | null =>
  TIME_CONTROL_PRESETS.find((p) => p.id === id)?.control ?? null;

/** Admin depth/time override for the opponent bot, when enabled in Settings. */
function botLimits(): { maxDepth?: number; timeMs?: number } {
  const s = useSettings.getState();
  return s.adminUnlocked && s.botOverride ? { maxDepth: s.botDepth, timeMs: s.botTimeMs } : {};
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Owns the authoritative Game, ChessClock and AI client, and publishes an immutable view to the
 * store. Every state transition goes through here.
 */
class GameSession {
  game: Game;
  readonly config: GameConfig;
  readonly clock: ChessClock | null;
  readonly gameId: number;
  private ai: AiClient;
  private phase: Phase = 'playing';
  private result: GameResult | null = null;
  private reviewPly: number | null = null;
  private aiToken = 0;
  private aiThinking = false;
  private flagTimer: ReturnType<typeof setTimeout> | null = null;
  /** Clock state at the start of each ply (index = cursor). */
  private clockSnaps: (ClockSnapshot | null)[] = [];
  private takebacks = 0;
  private drawOffer: Color | null = null;
  private drawDeclinedAtPly: number | null = null;
  private seq = 0;
  private animate: AnimationHint[] = [];
  private reward: Reward | null = null;
  private toast: SessionView['toast'] = null;
  private toastId = 0;

  constructor(config: GameConfig, ai: AiClient, gameId: number, saved?: SavedGame) {
    this.config = config;
    this.ai = ai;
    this.gameId = gameId;
    const cv = getCompiledVariant(config.variantId);
    const tc = timeControlOf(config.timeControlId);
    this.game = new Game(cv, saved?.startFen ?? cv.def.startFen, saved?.moves ?? []);
    this.clock = tc ? new ChessClock(tc) : null;
    if (saved) {
      this.takebacks = saved.takebacks;
      this.clockSnaps = saved.clockSnaps ?? [];
      if (this.clock && saved.clock) {
        this.clock.restore(saved.clock);
        this.clock.pause();
        this.phase = this.clock.isPaused ? 'paused' : 'playing';
      }
    } else {
      this.clockSnaps[0] = this.clock?.snapshot() ?? null;
    }
  }

  get humanTurn(): boolean {
    return this.config.opponent === 'local' || this.game.turn === this.config.humanColor;
  }

  // ------------------------------------------------------------ lifecycle

  begin(): void {
    playSound('start');
    this.publish();
    this.scheduleFlag();
    void this.maybeAiTurn();
  }

  dispose(): void {
    this.aiToken++;
    this.ai.cancel();
    if (this.flagTimer) clearTimeout(this.flagTimer);
  }

  // ------------------------------------------------------------ moves

  /** Attempt a human move. Returns false if it was rejected. */
  tryMove(from: number, to: number, promotion = 0): boolean {
    if (this.phase !== 'playing' || !this.humanTurn || this.reviewPly !== null) return false;
    const m = this.game.findMove(from, to, promotion);
    if (m === null) {
      playSound('illegal');
      return false;
    }
    this.applyMove(m, false);
    return true;
  }

  private applyMove(m: Move, byAi: boolean): void {
    if (this.clock) {
      if (!this.clock.press()) {
        this.onFlag();
        return;
      }
    }
    const rec = this.game.play(m);
    this.drawOffer = null;
    this.clockSnaps.length = this.game.cursor;
    this.clockSnaps[this.game.cursor] = this.clock?.snapshot() ?? null;
    this.animate = rec.castle ? [{ from: rec.from, to: rec.to }, { from: rec.castle.rookFrom, to: rec.castle.rookTo }] : [{ from: rec.from, to: rec.to }];
    this.seq++;
    this.feedback(rec, byAi);
    const status = this.game.status();
    if (status) {
      this.end(status);
      return;
    }
    this.persist();
    this.publish();
    this.scheduleFlag();
    void this.maybeAiTurn();
  }

  private feedback(rec: MoveRecord, byAi: boolean): void {
    if (rec.check) playSound('check');
    else if (rec.promotion) playSound('promote');
    else if (rec.castle) playSound('castle');
    else if (rec.captured) playSound('capture');
    else playSound('move');
    if (!byAi && useSettings.getState().haptics) haptic(rec.captured ? [12, 30, 12] : 10);
  }

  /** Player-made variants travel with each AI request, since the worker has its own registry. */
  private customVariant() {
    return isCustomVariant(this.config.variantId) ? getVariant(this.config.variantId) : undefined;
  }

  private async maybeAiTurn(): Promise<void> {
    if (this.config.opponent !== 'ai' || this.phase !== 'playing' || this.humanTurn) return;
    const token = ++this.aiToken;
    this.aiThinking = true;
    this.publish();
    const started = performance.now();
    const side = this.game.turn;
    try {
      const res = await this.ai.think({
        variantId: this.config.variantId,
        customVariant: this.customVariant(),
        startFen: this.game.startFen,
        moves: this.game.uciHistory,
        level: this.config.aiLevel,
        ...botLimits(),
        clock: this.clock ? { remainingMs: this.clock.timeLeft(side), incrementMs: this.clock.control.incrementMs } : undefined,
      });
      // A short, natural "thinking" pause so instant replies don't feel robotic.
      const lowTime = this.clock && this.clock.timeLeft(side) < 15_000;
      const minDelay = lowTime ? 80 : 380 + Math.random() * 320;
      const wait = minDelay - (performance.now() - started);
      if (wait > 0) await sleep(wait);
      if (token !== this.aiToken || this.phase !== 'playing') return;
      const m = moveFromUci(this.game.positionCopy(), res.uci, this.game.legalMoves());
      this.aiThinking = false;
      if (m !== null) this.applyMove(m, true);
    } catch (e) {
      if (!(e instanceof AiCancelled)) console.error(e);
      if (token === this.aiToken) {
        this.aiThinking = false;
        this.publish();
      }
    }
  }

  private cancelAi(): void {
    this.aiToken++;
    if (this.aiThinking) this.ai.cancel();
    this.aiThinking = false;
  }

  // ------------------------------------------------------------ undo / redo / review

  undo(): void {
    if (this.phase === 'over' || !this.game.canUndo) return;
    this.cancelAi();
    this.exitReview();
    const hints: AnimationHint[] = [];
    const step = () => {
      const rec = this.game.undo();
      if (rec) {
        hints.push({ from: rec.to, to: rec.from });
        if (rec.castle) hints.push({ from: rec.castle.rookTo, to: rec.castle.rookFrom });
      }
    };
    step();
    if (this.config.opponent === 'ai') while (this.game.turn !== this.config.humanColor && this.game.canUndo) step();
    this.takebacks++;
    this.restoreClock();
    this.drawOffer = null;
    this.animate = hints;
    this.seq++;
    playSound('move');
    this.persist();
    this.publish();
    this.scheduleFlag();
    void this.maybeAiTurn();
  }

  redo(): void {
    if (this.phase === 'over' || this.config.opponent !== 'local' || !this.game.canRedo) return;
    this.exitReview();
    const rec = this.game.redo()!;
    this.restoreClock();
    this.animate = rec.castle ? [{ from: rec.from, to: rec.to }, { from: rec.castle.rookFrom, to: rec.castle.rookTo }] : [{ from: rec.from, to: rec.to }];
    this.seq++;
    this.feedback(rec, true);
    this.persist();
    this.publish();
    this.scheduleFlag();
  }

  private restoreClock(): void {
    const snap = this.clockSnaps[this.game.cursor];
    if (this.clock && snap) {
      this.clock.restore(snap);
      if (this.phase === 'paused') this.clock.pause();
    }
  }

  review(ply: number | null): void {
    const live = this.game.cursor;
    const next = ply === null || ply >= live ? null : Math.max(0, ply);
    if (next === this.reviewPly) return;
    const prevPly = this.reviewPly ?? live;
    const target = next ?? live;
    // Animate single steps through history; jumps just snap.
    this.animate = [];
    if (Math.abs(target - prevPly) === 1) {
      const rec = this.game.allRecords[Math.min(target, prevPly)];
      this.animate = target > prevPly ? [{ from: rec.from, to: rec.to }] : [{ from: rec.to, to: rec.from }];
      if (rec.castle) {
        this.animate.push(target > prevPly ? { from: rec.castle.rookFrom, to: rec.castle.rookTo } : { from: rec.castle.rookTo, to: rec.castle.rookFrom });
      }
      playSound(rec.captured ? 'capture' : 'move');
    }
    this.reviewPly = next;
    this.seq++;
    this.publish();
  }

  private exitReview(): void {
    this.reviewPly = null;
  }

  // ------------------------------------------------------------ clock & pause

  private scheduleFlag(): void {
    if (this.flagTimer) clearTimeout(this.flagTimer);
    this.flagTimer = null;
    if (!this.clock || this.phase !== 'playing') return;
    const ms = this.clock.msUntilFlag();
    if (!Number.isFinite(ms)) return;
    this.flagTimer = setTimeout(() => {
      if (this.clock?.checkFlag() !== null) this.onFlag();
      else this.scheduleFlag();
    }, ms + 5);
  }

  /** Called from the UI's animation loop as a second line of defence. */
  pollFlag(): void {
    if (this.phase === 'playing' && this.clock && this.clock.checkFlag() !== null) this.onFlag();
  }

  private onFlag(): void {
    if (this.phase === 'over' || !this.clock) return;
    const flagged = this.clock.flagged ?? this.game.turn;
    const pos = Position.fromFen(this.game.cv, this.game.fen);
    this.end(timeoutResult(pos, flagged));
  }

  pause(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.cancelAi();
    this.clock?.pause();
    if (this.flagTimer) clearTimeout(this.flagTimer);
    this.persist();
    this.publish();
  }

  resume(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.clock?.resume();
    this.publish();
    this.scheduleFlag();
    void this.maybeAiTurn();
  }

  // ------------------------------------------------------------ draw / resign / end

  resign(): void {
    if (this.phase === 'over') return;
    const loser = this.config.opponent === 'ai' ? this.config.humanColor : this.game.turn;
    this.end({ winner: (loser ^ 1) as Color, reason: 'resignation' });
  }

  get canOfferDraw(): boolean {
    return (
      this.phase === 'playing' && this.humanTurn && this.game.cursor >= 2 && this.drawOffer === null &&
      (this.drawDeclinedAtPly === null || this.game.cursor - this.drawDeclinedAtPly >= 6)
    );
  }

  async offerDraw(): Promise<void> {
    if (!this.canOfferDraw) return;
    if (this.config.opponent === 'local') {
      this.drawOffer = this.game.turn;
      this.publish();
      return;
    }
    const token = this.aiToken;
    const ply = this.game.cursor;
    let humanScore: number;
    try {
      humanScore = await this.ai.assess({ variantId: this.config.variantId, customVariant: this.customVariant(), startFen: this.game.startFen, moves: this.game.uciHistory });
    } catch {
      return;
    }
    if (token !== this.aiToken || ply !== this.game.cursor || this.phase === 'over') return;
    const aiScore = -humanScore;
    const name = getAiLevel(this.config.aiLevel).name;
    if (aiScore <= -150 || (ply >= 60 && Math.abs(aiScore) <= 25)) {
      this.end({ winner: null, reason: 'agreement' });
    } else {
      this.drawDeclinedAtPly = ply;
      this.showToast(`${name} declines the draw.`, '🙅');
    }
  }

  answerDraw(accept: boolean): void {
    if (this.drawOffer === null) return;
    if (accept) {
      this.end({ winner: null, reason: 'agreement' });
      return;
    }
    this.drawOffer = null;
    this.drawDeclinedAtPly = this.game.cursor;
    this.showToast('Draw declined.', '🙅');
  }

  private showToast(text: string, icon?: string): void {
    this.toast = { id: ++this.toastId, text, icon };
    this.publish();
  }

  private end(result: GameResult): void {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.result = result;
    this.cancelAi();
    this.clock?.stop();
    if (this.flagTimer) clearTimeout(this.flagTimer);
    this.drawOffer = null;
    this.reviewPly = null;
    clearSavedGame();

    const human = this.config.opponent === 'ai' ? this.config.humanColor : null;
    const outcome: Outcome = result.winner === null ? 'draw' : human === null ? 'win' : result.winner === human ? 'win' : 'loss';
    if (human === null) playSound(result.winner === null ? 'draw' : 'win');
    else playSound(outcome === 'win' ? 'win' : outcome === 'loss' ? 'lose' : 'draw');

    this.reward = useProfile.getState().recordGame(this.summary(outcome, result));
    this.publish();
  }

  private summary(outcome: Outcome, result: GameResult): GameSummary {
    const cv = this.game.cv;
    const human = this.config.humanColor;
    const records = this.game.history;
    let worst = 0;
    let promotions = 0;
    for (const r of records) {
      if (r.color === human && r.promotion) promotions++;
      let bal = 0;
      for (const p of r.boardAfter) if (p) bal += (p > 0 ? 1 : -1) * cv.pieces[Math.abs(p)].def.value;
      worst = Math.min(worst, human === 0 ? bal : -bal);
    }
    return {
      variantId: this.config.variantId,
      opponent: this.config.opponent,
      aiLevel: this.config.aiLevel,
      outcome: this.config.opponent === 'local' ? 'draw' : outcome,
      reason: result.reason,
      plies: records.length,
      takebacks: this.takebacks,
      promotions,
      worstMaterial: worst,
      clockMs: this.clock?.control.initialMs ?? null,
    };
  }

  dismissReward(): void {
    this.reward = null;
    this.publish();
  }

  // ------------------------------------------------------------ persistence & view

  private persist(): void {
    if (this.phase === 'over') return;
    const saved: SavedGame = {
      config: this.config,
      startFen: this.game.startFen,
      moves: this.game.uciHistory,
      clock: this.clock?.snapshot() ?? null,
      clockSnaps: this.clockSnaps.slice(0, this.game.cursor + 1),
      takebacks: this.takebacks,
      savedAt: Date.now(),
    };
    save(SAVE_KEY, saved);
    useSession.setState({ savedGame: saved });
  }

  publish(): void {
    const g = this.game;
    const reviewing = this.reviewPly !== null;
    const ply = this.reviewPly ?? g.cursor;
    const board = g.boardAt(ply);
    const rec = ply > 0 ? g.allRecords[ply - 1] : null;
    let checkSquare: number | null = null;
    if (!reviewing) {
      if (g.inCheck) checkSquare = g.kingSquare[g.turn];
    } else if (rec?.check) {
      const sign = rec.color === 0 ? -1 : 1;
      checkSquare = board.findIndex((p) => p === g.cv.royalCode * sign);
    }
    const view: SessionView = {
      config: this.config,
      cv: g.cv,
      gameId: this.gameId,
      board,
      turn: reviewing ? g.sideToMoveAt(ply) : g.turn,
      lastMove: rec ? { from: rec.from, to: rec.to } : null,
      checkSquare,
      history: g.history,
      redoCount: g.allRecords.length - g.cursor,
      reviewPly: this.reviewPly,
      phase: this.phase,
      result: this.result,
      aiThinking: this.aiThinking,
      drawOffer: this.drawOffer,
      drawDeclinedAtPly: this.drawDeclinedAtPly,
      canUndo: this.phase !== 'over' && g.canUndo && (this.config.opponent === 'local' || g.history.some((r) => r.color === this.config.humanColor)),
      canRedo: this.phase !== 'over' && this.config.opponent === 'local' && g.canRedo,
      takebacks: this.takebacks,
      seq: this.seq,
      animate: this.animate,
      timed: !!this.clock,
      reward: this.reward,
      toast: this.toast,
    };
    useSession.setState({ view });
  }
}

// ------------------------------------------------------------------ public API (singleton)

let current: GameSession | null = null;
let ai: AiClient | null = null;
let gameCounter = 0;

export const session = (): GameSession | null => current;

export function startGame(config: GameConfig): void {
  current?.dispose();
  ai ??= new AiClient();
  clearSavedGame();
  current = new GameSession(config, ai, ++gameCounter);
  current.begin();
}

export function resumeSavedGame(): boolean {
  const saved = useSession.getState().savedGame;
  if (!saved) return false;
  current?.dispose();
  ai ??= new AiClient();
  try {
    current = new GameSession(saved.config, ai, ++gameCounter, saved);
  } catch {
    clearSavedGame();
    return false;
  }
  current.begin();
  return true;
}

export function leaveGame(): void {
  if (current) {
    current.pause();
    current.dispose();
  }
  current = null;
  useSession.setState({ view: null });
}

export function clearSavedGame(): void {
  remove(SAVE_KEY);
  useSession.setState({ savedGame: null });
}

/** Legal destinations for a piece on `from` (empty when it isn't the human's turn). */
export function legalTargets(from: number): Map<number, Move[]> {
  const out = new Map<number, Move[]>();
  if (!current) return out;
  for (const m of current.game.movesFrom(from)) {
    const to = (m >>> 8) & 0xff;
    out.set(to, [...(out.get(to) ?? []), m]);
  }
  return out;
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && current?.clock) current.pause();
  });
}
