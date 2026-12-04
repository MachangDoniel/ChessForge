import { create } from 'zustand';
import { registerCustomVariant, isCustomVariant } from '../variants';
import { parseCustomVariant } from '../variants/custom';
import { guestId } from '../state/identity';
import { useProfile } from '../state/profile';
import { load, remove, save } from '../state/storage';
import type { ClientMessage, CreateRoomRequest, QuickMatchRequest, RoomSnapshot, ServerMessage } from './protocol';

/** The multiplayer server (server/ in this repo). Empty = online play is off on this site. */
export const SERVER_URL: string = (import.meta.env.VITE_SERVER_URL ?? '').replace(/\/+$/, '');
export const onlineEnabled = SERVER_URL !== '';

const ROOM_KEY = 'chessforge.onlineRoom.v1';

export type ConnStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'error';

interface OnlineStore {
  code: string | null;
  status: ConnStatus;
  state: RoomSnapshot | null;
  /** performance.now() when `state` arrived, to run the clocks locally between updates. */
  receivedAt: number;
  error: string | null;
  /** A move shown before the server confirmed it. */
  pending: string | null;
}

export const useOnline = create<OnlineStore>(() => ({
  code: null, status: 'idle', state: null, receivedAt: 0, error: null, pending: null,
}));

let ws: WebSocket | null = null;
let retry = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

async function api<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(SERVER_URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok || data.error) throw new Error(data.error ?? `Server error (${res.status}).`);
  return data;
}

const playerName = () => useProfile.getState().profile.name;

export async function createOnlineRoom(req: Omit<CreateRoomRequest, 'name' | 'playerId'>): Promise<string> {
  const { code } = await api<{ code: string }>('/rooms', { ...req, name: playerName(), playerId: guestId() });
  joinRoom(code);
  return code;
}

export async function quickMatch(req: Omit<QuickMatchRequest, 'name' | 'playerId'>): Promise<string> {
  const { code } = await api<{ code: string }>('/quick', { ...req, name: playerName(), playerId: guestId() });
  joinRoom(code);
  return code;
}

export async function roomExists(code: string): Promise<boolean> {
  const res = await fetch(`${SERVER_URL}/rooms/${code}`);
  return res.ok;
}

function onServerMessage(msg: ServerMessage) {
  if (msg.type === 'error') {
    useOnline.setState({ error: msg.message, pending: null });
    return;
  }
  const s = msg.state;
  // Player-made games arrive with their definition; check it before building the board.
  if (s.customVariant && !isCustomVariant(s.variantId)) {
    try {
      registerCustomVariant(parseCustomVariant(s.customVariant));
    } catch {
      useOnline.setState({ error: 'This game uses pieces this version cannot load.', status: 'error' });
      return;
    }
  }
  useOnline.setState({ state: s, receivedAt: performance.now(), pending: null, error: null, status: 'open' });
}

function connect(code: string) {
  clearTimeout(retryTimer);
  const url = `${SERVER_URL.replace(/^http/, 'ws')}/rooms/${code}/ws`;
  const sock = new WebSocket(url);
  ws = sock;
  sock.onopen = () => {
    retry = 0;
    sock.send(JSON.stringify({ type: 'hello', playerId: guestId(), name: playerName() } satisfies ClientMessage));
  };
  sock.onmessage = (e) => {
    try {
      onServerMessage(JSON.parse(String(e.data)) as ServerMessage);
    } catch {
      // ignore malformed frames
    }
  };
  sock.onclose = () => {
    if (ws !== sock || useOnline.getState().code !== code) return;
    // Reconnect with backoff (1s, 2s, 4s … 15s) while the room is open in this tab.
    useOnline.setState({ status: 'reconnecting' });
    retryTimer = setTimeout(() => connect(code), Math.min(15_000, 1000 * 2 ** retry++));
  };
}

export function joinRoom(code: string): void {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(c)) {
    useOnline.setState({ error: 'A game code has 6 letters and numbers.' });
    return;
  }
  leaveRoom();
  save(ROOM_KEY, c);
  useOnline.setState({ code: c, status: 'connecting', state: null, error: null, pending: null });
  connect(c);
}

export function leaveRoom(): void {
  clearTimeout(retryTimer);
  const sock = ws;
  ws = null;
  sock?.close();
  remove(ROOM_KEY);
  useOnline.setState({ code: null, status: 'idle', state: null, error: null, pending: null });
}

/** The room this tab was in before a refresh, if any. */
export const savedRoom = (): string | null => load<string | null>(ROOM_KEY, null);

export function sendOnline(msg: ClientMessage): void {
  if (msg.type === 'move') useOnline.setState({ pending: msg.uci });
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  else useOnline.setState({ error: 'Not connected. Reconnecting…', pending: null });
}

export const inviteLink = (code: string): string => `${location.origin}${location.pathname}#/play/${code}`;
