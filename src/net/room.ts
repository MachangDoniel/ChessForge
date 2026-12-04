/**
 * Authoritative online game room. Pure and deterministic (time is passed in), so the
 * Cloudflare Durable Object (server/) only adds storage, sockets and alarms, and tests can
 * drive it directly. Every move is checked with the same engine the browser uses.
 */
import { TIME_CONTROL_PRESETS } from '../clock/chessClock';
import { compileVariant, type Color, type CompiledVariant } from '../engine/compile';
import { Game } from '../engine/game';
import { moveFromUci } from '../engine/notation';
import { timeoutResult, type GameResult } from '../engine/rules';
import type { VariantDefinition } from '../engine/variant';
import { VARIANTS, getCompiledVariant } from '../variants';
import { CustomError, parseCustomVariant } from '../variants/custom';
import type { ChatLine, ClientMessage, CreateRoomRequest, RoomSnapshot, TimeControlSpec } from './protocol';

export interface Seat {
  readonly playerId: string;
  readonly name: string;
}

export interface RoomState {
  readonly v: 1;
  readonly code: string;
  readonly variantId: string;
  readonly customVariant: VariantDefinition | null;
  readonly timeControlId: string;
  readonly timeControl: TimeControlSpec | null;
  /** Creator's colour wish; seats fill in join order otherwise. */
  readonly creator: { readonly playerId: string; readonly color: 'white' | 'black' | 'random' };
  readonly seats: readonly [Seat | null, Seat | null];
  readonly moves: readonly string[];
  /** Time left [white, black] at `turnStartedAt`. */
  readonly remaining: readonly [number, number];
  /** When the side to move's clock started (null = not running: before move 1, or game over). */
  readonly turnStartedAt: number | null;
  readonly result: GameResult | null;
  readonly drawOffer: Color | null;
  readonly rematch: readonly [boolean, boolean];
  readonly chat: readonly ChatLine[];
  readonly round: number;
  readonly lastActivity: number;
}

export class RoomError extends Error {}

export const ROOM_IDLE_MS = 24 * 60 * 60 * 1000;
const CHAT_MAX = 50;

const cvCache = new Map<string, CompiledVariant>();
export function compiledFor(state: Pick<RoomState, 'variantId' | 'customVariant'>): CompiledVariant {
  if (!state.customVariant) return getCompiledVariant(state.variantId);
  const key = JSON.stringify(state.customVariant);
  let cv = cvCache.get(key);
  if (!cv) {
    cv = compileVariant(state.customVariant);
    if (cvCache.size > 50) cvCache.clear();
    cvCache.set(key, cv);
  }
  return cv;
}

/** Drops control characters (newlines, escapes) from player text. */
const printable = (s: string): string => Array.from(s, (c) => (c.charCodeAt(0) < 32 ? ' ' : c)).join('');

export const cleanName = (name: unknown): string =>
  printable(typeof name === 'string' ? name : '').replace(/[<>]/g, '').trim().slice(0, 24) || 'Player';

export const validPlayerId = (id: unknown): id is string => typeof id === 'string' && /^cf_[0-9a-f]{24}$/.test(id);

/** Resolves the variant and time control of a create request (throws RoomError with a reason). */
export function resolveSetup(req: Pick<CreateRoomRequest, 'variantId' | 'customVariant' | 'timeControlId'>) {
  let variantId: string;
  let customVariant: VariantDefinition | null = null;
  if (req.customVariant !== undefined) {
    try {
      customVariant = parseCustomVariant(req.customVariant);
    } catch (e) {
      throw new RoomError(e instanceof CustomError ? e.message : 'Invalid custom game.');
    }
    variantId = customVariant.id;
  } else {
    if (!VARIANTS.some((v) => v.id === req.variantId)) throw new RoomError('Unknown game mode.');
    variantId = req.variantId!;
  }
  const preset = TIME_CONTROL_PRESETS.find((p) => p.id === req.timeControlId);
  if (!preset) throw new RoomError('Unknown time control.');
  return { variantId, customVariant, timeControlId: preset.id, timeControl: preset.control };
}

export function createRoom(code: string, req: CreateRoomRequest, now: number): RoomState {
  if (!validPlayerId(req.playerId)) throw new RoomError('Invalid player.');
  if (!['white', 'black', 'random'].includes(req.color)) throw new RoomError('Invalid colour.');
  const setup = resolveSetup(req);
  const initial = setup.timeControl?.initialMs ?? 0;
  return {
    v: 1, code, ...setup,
    creator: { playerId: req.playerId, color: req.color },
    seats: [null, null], moves: [], remaining: [initial, initial], turnStartedAt: null,
    result: null, drawOffer: null, rematch: [false, false], chat: [], round: 1, lastActivity: now,
  };
}

export function colorOf(state: RoomState, playerId: string): Color | null {
  if (state.seats[0]?.playerId === playerId) return 0;
  if (state.seats[1]?.playerId === playerId) return 1;
  return null;
}

/** Takes a seat (or reconnects to yours). Returns your colour, or null if you can only watch. */
export function join(state: RoomState, playerId: string, name: string, random: () => number): { state: RoomState; color: Color | null } {
  if (!validPlayerId(playerId)) throw new RoomError('Invalid player.');
  const existing = colorOf(state, playerId);
  if (existing !== null) return { state, color: existing };
  let color: Color | null;
  if (playerId === state.creator.playerId) {
    const wish = state.creator.color === 'white' ? 0 : state.creator.color === 'black' ? 1 : (random() < 0.5 ? 0 : 1);
    color = state.seats[wish] ? (state.seats[wish ^ 1] ? null : ((wish ^ 1) as Color)) : wish;
  } else {
    // Leave the creator's wished seat free until they arrive.
    const reserved = state.seats.some((s) => s?.playerId === state.creator.playerId) || state.creator.color === 'random'
      ? null
      : state.creator.color === 'white' ? 0 : 1;
    const free = ([0, 1] as Color[]).filter((c) => !state.seats[c] && c !== reserved);
    color = free[0] ?? null;
  }
  if (color === null) return { state, color: null };
  const seats = [...state.seats] as [Seat | null, Seat | null];
  seats[color] = { playerId, name: cleanName(name) };
  return { state: { ...state, seats }, color };
}

const turnOf = (state: RoomState): Color =>
  (((compiledFor(state).def.startFen.split(' ')[1] === 'b' ? 1 : 0) + state.moves.length) % 2) as Color;

/** Time left for each side right now. */
export function remainingAt(state: RoomState, now: number): [number, number] {
  const r: [number, number] = [state.remaining[0], state.remaining[1]];
  if (state.timeControl && state.turnStartedAt !== null && !state.result) {
    const side = turnOf(state);
    r[side] = Math.max(0, r[side] - (now - state.turnStartedAt));
  }
  return r;
}

/** When the side to move runs out of time (for the alarm), or null. */
export function flagDueAt(state: RoomState): number | null {
  if (!state.timeControl || state.turnStartedAt === null || state.result) return null;
  return state.turnStartedAt + state.remaining[turnOf(state)];
}

function finish(state: RoomState, result: GameResult, now: number): RoomState {
  return { ...state, result, remaining: remainingAt(state, now), turnStartedAt: null, drawOffer: null, lastActivity: now };
}

/** Ends the game on time if the side to move has flagged. */
export function checkFlag(state: RoomState, now: number): RoomState {
  const due = flagDueAt(state);
  if (due === null || now < due) return state;
  const side = turnOf(state);
  const game = new Game(compiledFor(state), compiledFor(state).def.startFen, state.moves);
  const result = timeoutResult(game.positionCopy(), side);
  const remaining = remainingAt(state, now);
  remaining[side] = 0;
  return { ...finish(state, result, now), remaining };
}

function requireSeat(color: Color | null): Color {
  if (color === null) throw new RoomError('You are watching this game.');
  return color;
}

/** Applies one message from the player in seat `color` (null = spectator). */
export function handle(state: RoomState, color: Color | null, msg: ClientMessage, now: number): RoomState {
  state = checkFlag(state, now);
  switch (msg.type) {
    case 'hello':
      return state;
    case 'move': {
      const me = requireSeat(color);
      if (state.result) throw new RoomError('The game is over.');
      if (!state.seats[0] || !state.seats[1]) throw new RoomError('Waiting for an opponent.');
      if (msg.ply !== state.moves.length) throw new RoomError('Out of date: refresh the position.');
      if (turnOf(state) !== me) throw new RoomError('Not your turn.');
      const cv = compiledFor(state);
      const game = new Game(cv, cv.def.startFen, state.moves);
      const m = typeof msg.uci === 'string' && msg.uci.length <= 8 ? moveFromUci(game.positionCopy(), msg.uci) : null;
      if (m === null) throw new RoomError('Illegal move.');
      game.play(m);
      const remaining = remainingAt(state, now);
      if (state.timeControl && state.turnStartedAt !== null) remaining[me] += state.timeControl.incrementMs;
      const next: RoomState = {
        ...state, moves: [...state.moves, msg.uci], remaining,
        // The clock starts once White has made the first move.
        turnStartedAt: state.timeControl ? now : null,
        drawOffer: state.drawOffer === me ? me : null, lastActivity: now,
      };
      const result = game.status();
      return result ? finish(next, result, now) : next;
    }
    case 'resign': {
      const me = requireSeat(color);
      if (state.result) return state;
      return finish(state, { winner: (me ^ 1) as Color, reason: 'resignation' }, now);
    }
    case 'draw-offer': {
      const me = requireSeat(color);
      if (state.result || state.drawOffer !== null) return state;
      return { ...state, drawOffer: me, lastActivity: now };
    }
    case 'draw-answer': {
      const me = requireSeat(color);
      if (state.result || state.drawOffer === null || state.drawOffer === me) return state;
      return msg.accept ? finish(state, { winner: null, reason: 'agreement' }, now) : { ...state, drawOffer: null, lastActivity: now };
    }
    case 'rematch': {
      const me = requireSeat(color);
      if (!state.result) return state;
      const rematch: [boolean, boolean] = [state.rematch[0], state.rematch[1]];
      rematch[me] = true;
      if (!(rematch[0] && rematch[1])) return { ...state, rematch, lastActivity: now };
      const initial = state.timeControl?.initialMs ?? 0;
      return {
        ...state, seats: [state.seats[1], state.seats[0]], moves: [], remaining: [initial, initial], turnStartedAt: null,
        result: null, drawOffer: null, rematch: [false, false], round: state.round + 1, lastActivity: now,
      };
    }
    case 'chat': {
      const me = requireSeat(color);
      const text = typeof msg.text === 'string' ? printable(msg.text).trim().slice(0, 200) : '';
      if (!text) return state;
      const line: ChatLine = { color: me, name: state.seats[me]?.name ?? 'Player', text, at: now };
      return { ...state, chat: [...state.chat, line].slice(-CHAT_MAX), lastActivity: now };
    }
    default:
      throw new RoomError('Unknown message.');
  }
}

/** What one connection sees. */
export function snapshot(state: RoomState, now: number, you: Color | null, connected: readonly [boolean, boolean]): RoomSnapshot {
  return {
    code: state.code,
    variantId: state.variantId,
    customVariant: state.customVariant,
    timeControlId: state.timeControlId,
    timeControl: state.timeControl,
    players: [0, 1].map((c) => (state.seats[c] ? { name: state.seats[c]!.name, connected: connected[c] } : null)) as [RoomSnapshot['players'][0], RoomSnapshot['players'][1]],
    startFen: compiledFor(state).def.startFen,
    moves: state.moves,
    clock: state.timeControl ? remainingAt(state, now) : null,
    clockRunning: flagDueAt(state) !== null,
    result: state.result,
    drawOffer: state.drawOffer,
    rematch: state.rematch,
    chat: state.chat,
    you,
    round: state.round,
  };
}
