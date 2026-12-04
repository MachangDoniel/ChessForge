/**
 * Monotonic chess clock. Remaining time is never decremented per tick: the displayed value is derived
 * from `remaining[active] - (now() - turnStartedAt)`, so rendering frequency cannot introduce drift.
 * `now` is injected (performance.now() in the app, a fake in tests).
 */
export type Side = 0 | 1;

export interface TimeControl {
  readonly initialMs: number;
  readonly incrementMs: number;
}

export interface ClockSnapshot {
  readonly remaining: readonly [number, number];
  readonly active: Side;
  readonly started: boolean;
  readonly flagged: Side | null;
}

export class ChessClock {
  readonly control: TimeControl;
  private readonly now: () => number;
  private remaining: [number, number];
  private activeSide: Side = 0;
  /** Clocks start running once the first move has been made (White's first move is free). */
  private started = false;
  private paused = false;
  private turnStartedAt = 0;
  private flaggedSide: Side | null = null;

  constructor(control: TimeControl, now: () => number = () => performance.now()) {
    this.control = control;
    this.now = now;
    this.remaining = [control.initialMs, control.initialMs];
  }

  get active(): Side {
    return this.activeSide;
  }
  get running(): boolean {
    return this.started && !this.paused && this.flaggedSide === null;
  }
  get isPaused(): boolean {
    return this.paused;
  }
  get flagged(): Side | null {
    return this.flaggedSide;
  }

  /** Live remaining time for `side`, in ms (never negative). */
  timeLeft(side: Side): number {
    let t = this.remaining[side];
    if (side === this.activeSide && this.running) t -= this.now() - this.turnStartedAt;
    return Math.max(0, t);
  }

  /**
   * Call after the active side has completed a move. Returns false (and flags) if their time
   * had already expired, in which case the move must be rejected.
   */
  press(): boolean {
    if (this.flaggedSide !== null) return false;
    const side = this.activeSide;
    if (this.started && !this.paused) {
      this.remaining[side] -= this.now() - this.turnStartedAt;
      if (this.remaining[side] <= 0) {
        this.remaining[side] = 0;
        this.flaggedSide = side;
        return false;
      }
    }
    if (this.started) this.remaining[side] += this.control.incrementMs;
    this.started = true;
    this.activeSide = (side ^ 1) as Side;
    this.turnStartedAt = this.now();
    return true;
  }

  /** Detects expiry of the running side. Returns the flagged side, if any. */
  checkFlag(): Side | null {
    if (this.running && this.timeLeft(this.activeSide) <= 0) {
      this.remaining[this.activeSide] = 0;
      this.flaggedSide = this.activeSide;
    }
    return this.flaggedSide;
  }

  /** Milliseconds until the active side flags (Infinity if not running). For scheduling a timeout. */
  msUntilFlag(): number {
    return this.running ? this.timeLeft(this.activeSide) : Infinity;
  }

  pause(): void {
    if (!this.running) return;
    this.remaining[this.activeSide] -= this.now() - this.turnStartedAt;
    this.paused = true;
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.turnStartedAt = this.now();
  }

  /** Stops the clock permanently (game over) while keeping the displayed times. */
  stop(): void {
    this.pause();
  }

  snapshot(): ClockSnapshot {
    return {
      remaining: [this.timeLeft(0), this.timeLeft(1)],
      active: this.activeSide,
      started: this.started,
      flagged: this.flaggedSide,
    };
  }

  /** Restores a snapshot (used by undo/redo). The clock resumes for the snapshot's active side unless paused. */
  restore(s: ClockSnapshot): void {
    this.remaining = [s.remaining[0], s.remaining[1]];
    this.activeSide = s.active;
    this.started = s.started;
    this.flaggedSide = s.flagged;
    this.turnStartedAt = this.now();
  }
}

export function formatClock(ms: number): string {
  if (ms < 10_000) {
    const tenths = Math.floor(ms / 100);
    return `${Math.floor(tenths / 10)}.${tenths % 10}`;
  }
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export const TIME_CONTROL_PRESETS: readonly { id: string; label: string; category: string; control: TimeControl | null }[] = [
  { id: '1+0', label: '1 min', category: 'Bullet', control: { initialMs: 60_000, incrementMs: 0 } },
  { id: '3+2', label: '3 | 2', category: 'Blitz', control: { initialMs: 180_000, incrementMs: 2_000 } },
  { id: '5+0', label: '5 min', category: 'Blitz', control: { initialMs: 300_000, incrementMs: 0 } },
  { id: '10+0', label: '10 min', category: 'Rapid', control: { initialMs: 600_000, incrementMs: 0 } },
  { id: '15+10', label: '15 | 10', category: 'Rapid', control: { initialMs: 900_000, incrementMs: 10_000 } },
  { id: '30+0', label: '30 min', category: 'Classical', control: { initialMs: 1_800_000, incrementMs: 0 } },
  { id: 'none', label: 'No clock', category: 'Relaxed', control: null },
];
