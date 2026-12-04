/**
 * Messages between the browser and the multiplayer server (server/). Pure types: shared by both.
 */
import type { Color, GameResult, VariantDefinition } from '../engine';

export interface TimeControlSpec {
  readonly initialMs: number;
  readonly incrementMs: number;
}

export interface CreateRoomRequest {
  /** A built-in variant id, or omitted when customVariant is given. */
  readonly variantId?: string;
  /** A player-made variant (checked on the server with parseCustomVariant). */
  readonly customVariant?: unknown;
  readonly timeControlId: string;
  readonly color: 'white' | 'black' | 'random';
  readonly name: string;
  readonly playerId: string;
}

export interface QuickMatchRequest {
  readonly variantId: string;
  readonly timeControlId: string;
  readonly name: string;
  readonly playerId: string;
}

export interface RoomCreated {
  readonly code: string;
}

export interface RoomInfo {
  readonly code: string;
  readonly variantName: string;
  readonly timeControlId: string;
  readonly open: boolean;
}

export type ClientMessage =
  | { readonly type: 'hello'; readonly playerId: string; readonly name: string }
  | { readonly type: 'move'; readonly uci: string; readonly ply: number }
  | { readonly type: 'resign' }
  | { readonly type: 'draw-offer' }
  | { readonly type: 'draw-answer'; readonly accept: boolean }
  | { readonly type: 'rematch' }
  | { readonly type: 'chat'; readonly text: string };

export interface ChatLine {
  readonly color: Color;
  readonly name: string;
  readonly text: string;
  readonly at: number;
}

export interface PlayerView {
  readonly name: string;
  readonly connected: boolean;
}

export interface RoomSnapshot {
  readonly code: string;
  readonly variantId: string;
  /** Present for player-made variants, so the browser can build the board. */
  readonly customVariant: VariantDefinition | null;
  readonly timeControlId: string;
  readonly timeControl: TimeControlSpec | null;
  /** [white, black]; null while the seat is empty. */
  readonly players: readonly [PlayerView | null, PlayerView | null];
  readonly startFen: string;
  readonly moves: readonly string[];
  /** Milliseconds left for [white, black] at the moment the snapshot was sent. */
  readonly clock: readonly [number, number] | null;
  /** True while the side to move's clock is running. */
  readonly clockRunning: boolean;
  readonly result: GameResult | null;
  readonly drawOffer: Color | null;
  readonly rematch: readonly [boolean, boolean];
  readonly chat: readonly ChatLine[];
  /** Your colour, or null if you are watching. */
  readonly you: Color | null;
  /** Increments on every new game in the room (rematches). */
  readonly round: number;
}

export type ServerMessage =
  | { readonly type: 'state'; readonly state: RoomSnapshot }
  | { readonly type: 'error'; readonly message: string };
