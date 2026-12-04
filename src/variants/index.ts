import { compileVariant, type CompiledVariant } from '../engine/compile';
import { deepFreeze } from '../engine/util';
import { validateVariant } from '../engine/validate';
import type { VariantDefinition } from '../engine/variant';
import { AMAZON } from './amazon';
import { ARCHBISHOP } from './archbishop';
import { CHANCELLOR } from './chancellor';
import { CLASSIC } from './classic';

/** The curated, immutable list of playable modes (display order). */
export const VARIANTS: readonly VariantDefinition[] = deepFreeze([CLASSIC, AMAZON, ARCHBISHOP, CHANCELLOR]);

for (const v of VARIANTS) validateVariant(v);

const compiled = new Map<string, CompiledVariant>();

export function getVariant(id: string): VariantDefinition {
  const v = VARIANTS.find((x) => x.id === id);
  if (!v) throw new Error(`Unknown variant "${id}"`);
  return v;
}

/** Compiled tables are cached per variant id. */
export function getCompiledVariant(id: string): CompiledVariant {
  let cv = compiled.get(id);
  if (!cv) {
    cv = compileVariant(getVariant(id));
    compiled.set(id, cv);
  }
  return cv;
}
