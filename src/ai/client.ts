import type { WorkerRequest, WorkerResponse } from './protocol';
import type { ThinkRequest, ThinkResult } from './think';

export class AiCancelled extends Error {
  constructor() {
    super('AI search cancelled');
  }
}

/**
 * Promise API over the search Web Worker. Cancelling terminates the worker (a synchronous search
 * cannot be interrupted by messages) and a fresh one is spawned lazily on the next request.
 */
export class AiClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, { resolve: (r: WorkerResponse) => void; reject: (e: Error) => void }>();

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const p = this.pending.get(e.data.id);
        if (!p) return;
        this.pending.delete(e.data.id);
        p.resolve(e.data);
      };
      this.worker.onerror = (e) => {
        for (const p of this.pending.values()) p.reject(new Error(e.message || 'AI worker crashed'));
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
    }
    return this.worker;
  }

  private send(msg: Omit<WorkerRequest, 'id'>): Promise<WorkerResponse> {
    const id = this.nextId++;
    const worker = this.ensureWorker();
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ ...msg, id } as WorkerRequest);
    });
  }

  async think(req: ThinkRequest): Promise<ThinkResult> {
    const res = await this.send({ kind: 'think', req });
    if (!res.ok) throw new Error(res.error);
    return res.think!;
  }

  /** Score (centipawns) for the side to move. */
  async assess(req: Omit<ThinkRequest, 'level'>): Promise<number> {
    const res = await this.send({ kind: 'assess', req });
    if (!res.ok) throw new Error(res.error);
    return res.assess!;
  }

  cancel(): void {
    if (!this.worker) return;
    this.worker.terminate();
    this.worker = null;
    for (const p of this.pending.values()) p.reject(new AiCancelled());
    this.pending.clear();
  }

  dispose(): void {
    this.cancel();
  }
}
