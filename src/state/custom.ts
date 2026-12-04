import { create } from 'zustand';
import type { VariantDefinition } from '../engine';
import { registerCustomVariant, unregisterCustomVariant } from '../variants';
import { CustomError, buildPiece, parseCustomVariant, type CustomPieceSpec } from '../variants/custom';
import { load, save } from './storage';

/**
 * The player's own pieces and games (Pro), kept in this browser. Saved variants are
 * self-contained: they carry copies of the custom pieces they use.
 */

const PIECES_KEY = 'chessforge.customPieces.v1';
const VARIANTS_KEY = 'chessforge.customVariants.v1';

export function newId(prefix: 'cp' | 'custom'): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return `${prefix}-${Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 8)}`;
}

/** Loads stored variants, dropping any that no longer pass the checks. */
function loadVariants(): VariantDefinition[] {
  const out: VariantDefinition[] = [];
  for (const raw of load<unknown[]>(VARIANTS_KEY, [])) {
    try {
      const def = parseCustomVariant(raw);
      registerCustomVariant(def);
      out.push(def);
    } catch {
      // skip broken entries
    }
  }
  return out;
}

function loadPieces(): CustomPieceSpec[] {
  return load<CustomPieceSpec[]>(PIECES_KEY, []).filter((spec) => {
    try {
      buildPiece(spec);
      return true;
    } catch {
      return false;
    }
  });
}

interface CustomStore {
  pieces: CustomPieceSpec[];
  variants: VariantDefinition[];
  savePiece: (spec: CustomPieceSpec) => void;
  deletePiece: (id: string) => void;
  /** Checks, registers and stores a variant; throws CustomError with a readable reason. */
  saveVariant: (def: VariantDefinition) => VariantDefinition;
  deleteVariant: (id: string) => void;
  /** Adds a game someone shared (a share link). Returns its id. */
  importShared: (json: unknown) => string;
}

export const useCustom = create<CustomStore>((set, get) => ({
  pieces: loadPieces(),
  variants: loadVariants(),

  savePiece: (spec) => {
    buildPiece(spec);
    const pieces = [...get().pieces.filter((p) => p.id !== spec.id), spec];
    set({ pieces });
    save(PIECES_KEY, pieces);
  },
  deletePiece: (id) => {
    const pieces = get().pieces.filter((p) => p.id !== id);
    set({ pieces });
    save(PIECES_KEY, pieces);
  },
  saveVariant: (def) => {
    const checked = parseCustomVariant(JSON.parse(JSON.stringify(def)));
    registerCustomVariant(checked);
    const variants = [...get().variants.filter((v) => v.id !== checked.id), checked];
    set({ variants });
    save(VARIANTS_KEY, variants);
    return checked;
  },
  deleteVariant: (id) => {
    unregisterCustomVariant(id);
    const variants = get().variants.filter((v) => v.id !== id);
    set({ variants });
    save(VARIANTS_KEY, variants);
  },
  importShared: (json) => {
    const def = parseCustomVariant(json);
    const existing = get().variants.find((v) => JSON.stringify(v) === JSON.stringify(def));
    if (existing) return existing.id;
    // A fresh id, so importing never overwrites one of your own games.
    const copy = { ...def, id: newId('custom') };
    get().saveVariant(copy);
    return copy.id;
  },
}));

// ----- share links: #/g/<base64url JSON> -----

export function shareLink(def: VariantDefinition): string {
  const json = JSON.stringify(def);
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${location.origin}${location.pathname}#/g/${b64}`;
}

/** Reads a shared game from the URL hash, if there is one. */
export function readSharedFromHash(hash: string): unknown | null {
  const m = /^#\/g\/([A-Za-z0-9_-]{10,20000})$/.exec(hash);
  if (!m) return null;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new CustomError('This link is damaged.');
  }
}
