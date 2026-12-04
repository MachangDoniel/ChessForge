/// <reference lib="webworker" />
import { getCompiledVariant } from '../variants';
import type { WorkerRequest, WorkerResponse } from './protocol';
import { assess, think } from './think';

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  let res: WorkerResponse;
  try {
    const cv = getCompiledVariant(msg.req.variantId);
    res = msg.kind === 'think'
      ? { id: msg.id, ok: true, think: think(cv, msg.req) }
      : { id: msg.id, ok: true, assess: assess(cv, msg.req) };
  } catch (err) {
    res = { id: msg.id, ok: false, error: String((err as Error)?.message ?? err) };
  }
  (self as unknown as Worker).postMessage(res);
};
