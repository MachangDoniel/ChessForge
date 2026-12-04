/**
 * ChessForge multiplayer server (Cloudflare Worker).
 *
 *   POST /rooms           create a room → { code }
 *   GET  /rooms/:code     room info (for the join screen)
 *   GET  /rooms/:code/ws  WebSocket into the room's Durable Object
 *   POST /quick           quick match: join a waiting room or open one → { code }
 *
 * The game rules live in ../src/net/room.ts (shared with the site and its tests); every move
 * is checked with the same engine the browser uses.
 */
import { DurableObject } from 'cloudflare:workers';
import type { Color } from '../../src/engine/compile';
import type { ClientMessage, CreateRoomRequest, QuickMatchRequest, RoomInfo, ServerMessage } from '../../src/net/protocol';
import {
  ROOM_IDLE_MS, RoomError, checkFlag, colorOf, createRoom, flagDueAt, handle, join, resolveSetup, snapshot, validPlayerId,
  type RoomState,
} from '../../src/net/room';

interface Env {
  ROOMS: DurableObjectNamespace<GameRoom>;
  QUEUES: DurableObjectNamespace<MatchQueue>;
  ALLOWED_ORIGINS: string;
}

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  return allowed.includes(origin)
    ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' }
    : {};
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

// Best-effort per-isolate limit on room creation (protects against scripts spamming rooms).
const recent = new Map<string, number[]>();
function rateLimited(ip: string, now: number): boolean {
  const list = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  recent.set(ip, list);
  if (recent.size > 5000) recent.clear();
  return list.length > 20;
}

async function readJson<T>(req: Request): Promise<T> {
  const text = await req.text();
  if (text.length > 40_000) throw new RoomError('Request too large.');
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new RoomError('Bad request.');
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const headers = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      if (url.pathname === '/' || url.pathname === '/health') return json({ ok: true, service: 'chessforge-server' }, 200, headers);

      if ((url.pathname === '/rooms' || url.pathname === '/quick') && req.method === 'POST') {
        if (!headers['Access-Control-Allow-Origin']) return json({ error: 'Origin not allowed.' }, 403);
        if (rateLimited(req.headers.get('CF-Connecting-IP') ?? 'unknown', Date.now())) return json({ error: 'Too many games. Wait a minute.' }, 429, headers);
        if (url.pathname === '/rooms') {
          const body = await readJson<CreateRoomRequest>(req);
          const code = newCode();
          const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).init(code, body);
          return json(res.error ? { error: res.error } : { code }, res.error ? 400 : 200, headers);
        }
        const body = await readJson<QuickMatchRequest>(req);
        if (!validPlayerId(body.playerId)) throw new RoomError('Invalid player.');
        resolveSetup({ variantId: body.variantId, timeControlId: body.timeControlId });
        const queue = env.QUEUES.get(env.QUEUES.idFromName(`${body.variantId}|${body.timeControlId}`));
        const res = await queue.match(body);
        return json(res, res.error ? 400 : 200, headers);
      }

      const m = /^\/rooms\/([A-Z0-9]{6})(\/ws)?$/.exec(url.pathname);
      if (m) {
        const stub = env.ROOMS.get(env.ROOMS.idFromName(m[1]));
        if (m[2]) {
          if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'Expected a WebSocket.' }, 426);
          const origin = req.headers.get('Origin') ?? '';
          if (!env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).includes(origin)) return json({ error: 'Origin not allowed.' }, 403);
          return stub.fetch(req);
        }
        const info = await stub.info();
        return info ? json(info, 200, headers) : json({ error: 'No game with that code.' }, 404, headers);
      }
      return json({ error: 'Not found.' }, 404, headers);
    } catch (e) {
      const message = e instanceof RoomError ? e.message : 'Server error.';
      if (!(e instanceof RoomError)) console.error(e);
      return json({ error: message }, e instanceof RoomError ? 400 : 500, headers);
    }
  },
};

interface SocketTag {
  playerId: string | null;
  color: Color | null;
}

/** One game room. State lives in Durable Object storage; sockets use the hibernation API. */
export class GameRoom extends DurableObject<Env> {
  private state: RoomState | null | undefined;

  private async load(): Promise<RoomState | null> {
    if (this.state === undefined) this.state = (await this.ctx.storage.get<RoomState>('room')) ?? null;
    return this.state;
  }

  private async store(next: RoomState): Promise<void> {
    this.state = next;
    await this.ctx.storage.put('room', next);
    const due = flagDueAt(next);
    const idle = next.lastActivity + ROOM_IDLE_MS;
    await this.ctx.storage.setAlarm(due !== null ? Math.min(due, idle) : idle);
  }

  async init(code: string, req: CreateRoomRequest): Promise<{ error?: string }> {
    if (await this.load()) return { error: 'Code clash, try again.' };
    try {
      await this.store(createRoom(code, req, Date.now()));
      return {};
    } catch (e) {
      return { error: e instanceof RoomError ? e.message : 'Could not create the game.' };
    }
  }

  async info(): Promise<RoomInfo | null> {
    const s = await this.load();
    if (!s) return null;
    const cvName = s.customVariant?.name ?? s.variantId;
    return { code: s.code, variantName: cvName, timeControlId: s.timeControlId, open: !s.seats[0] || !s.seats[1] };
  }

  /** Seats are open for the creator (quick match) — used by the queue to check a room is still waiting. */
  async waiting(): Promise<boolean> {
    const s = await this.load();
    return !!s && !s.result && s.moves.length === 0 && (!s.seats[0] || !s.seats[1]);
  }

  async fetch(): Promise<Response> {
    const s = await this.load();
    if (!s) return new Response('No game with that code.', { status: 404 });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null, color: null } satisfies SocketTag);
    return new Response(null, { status: 101, webSocket: client });
  }

  private connected(state: RoomState): [boolean, boolean] {
    const on: [boolean, boolean] = [false, false];
    for (const ws of this.ctx.getWebSockets()) {
      const tag = ws.deserializeAttachment() as SocketTag;
      if (tag.playerId) {
        const c = colorOf(state, tag.playerId);
        if (c !== null) on[c] = true;
      }
    }
    return on;
  }

  private broadcast(state: RoomState): void {
    const now = Date.now();
    const connected = this.connected(state);
    for (const ws of this.ctx.getWebSockets()) {
      const tag = ws.deserializeAttachment() as SocketTag;
      const you = tag.playerId ? colorOf(state, tag.playerId) : null;
      this.send(ws, { type: 'state', state: snapshot(state, now, you, connected) });
    }
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // socket already closed
    }
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    let state = await this.load();
    if (!state || typeof raw !== 'string' || raw.length > 4000) return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      return this.send(ws, { type: 'error', message: 'Bad message.' });
    }
    const tag = ws.deserializeAttachment() as SocketTag;
    const now = Date.now();
    try {
      if (msg.type === 'hello') {
        const joined = join(state, msg.playerId, msg.name, Math.random);
        state = { ...joined.state, lastActivity: now };
        ws.serializeAttachment({ playerId: msg.playerId, color: joined.color } satisfies SocketTag);
      } else {
        if (!tag.playerId) throw new RoomError('Say hello first.');
        state = handle(state, colorOf(state, tag.playerId), msg, now);
      }
      await this.store(state);
      this.broadcast(state);
    } catch (e) {
      this.send(ws, { type: 'error', message: e instanceof RoomError ? e.message : 'Server error.' });
      if (!(e instanceof RoomError)) console.error(e);
      // Resync the sender so it drops any move it showed early.
      const tagNow = ws.deserializeAttachment() as SocketTag;
      const you = tagNow.playerId ? colorOf(state, tagNow.playerId) : null;
      this.send(ws, { type: 'state', state: snapshot(state, Date.now(), you, this.connected(state)) });
    }
  }

  async webSocketClose(): Promise<void> {
    const state = await this.load();
    if (state) this.broadcast(state);
  }

  async alarm(): Promise<void> {
    const state = await this.load();
    if (!state) return;
    const now = Date.now();
    if (now >= state.lastActivity + ROOM_IDLE_MS) {
      for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'Game expired');
      await this.ctx.storage.deleteAll();
      this.state = null;
      return;
    }
    const next = checkFlag(state, now);
    await this.store(next);
    if (next !== state) this.broadcast(next);
  }
}

/** Quick match for one mode + time control: pairs the next two players. */
export class MatchQueue extends DurableObject<Env> {
  async match(req: QuickMatchRequest): Promise<{ code?: string; error?: string }> {
    const waiting = await this.ctx.storage.get<{ code: string; playerId: string; at: number }>('waiting');
    if (waiting && Date.now() - waiting.at < 5 * 60_000) {
      if (waiting.playerId === req.playerId) return { code: waiting.code };
      const room = this.env.ROOMS.get(this.env.ROOMS.idFromName(waiting.code));
      if (await room.waiting()) {
        await this.ctx.storage.delete('waiting');
        return { code: waiting.code };
      }
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = newCode();
      const res = await this.env.ROOMS.get(this.env.ROOMS.idFromName(code)).init(code, { ...req, color: 'random' });
      if (res.error === 'Code clash, try again.') continue;
      if (res.error) return { error: res.error };
      await this.ctx.storage.put('waiting', { code, playerId: req.playerId, at: Date.now() });
      return { code };
    }
    return { error: 'Could not start a game. Try again.' };
  }
}
