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

/** Player-made variants (already checked with checkCustomVariant), by id. */
const custom = new Map<string, VariantDefinition>();

export function registerCustomVariant(def: VariantDefinition): void {
  custom.set(def.id, deepFreeze(structuredClone(def)));
  compiled.delete(def.id);
}

export function unregisterCustomVariant(id: string): void {
  custom.delete(id);
  compiled.delete(id);
}

export const isCustomVariant = (id: string): boolean => custom.has(id);

export function getVariant(id: string): VariantDefinition {
  const v = VARIANTS.find((x) => x.id === id) ?? custom.get(id);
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
