import type { ThinkRequest, ThinkResult } from './think';

export type WorkerRequest =
  | { readonly id: number; readonly kind: 'think'; readonly req: ThinkRequest }
  | { readonly id: number; readonly kind: 'assess'; readonly req: Omit<ThinkRequest, 'level'> };

export type WorkerResponse =
  | { readonly id: number; readonly ok: true; readonly think?: ThinkResult; readonly assess?: number }
  | { readonly id: number; readonly ok: false; readonly error: string };
