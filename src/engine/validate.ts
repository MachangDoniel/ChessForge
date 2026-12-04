import { compileVariant } from './compile';
import { Position } from './position';
import { resolvePiece, type VariantDefinition } from './variant';

/** Throws a descriptive error if a variant definition is inconsistent. Used for built-ins and (later) user variants. */
export function validateVariant(def: VariantDefinition): void {
  const fail = (msg: string) => {
    throw new Error(`Variant "${def.id}": ${msg}`);
  };
  const piece = (id: string) => {
    const p = resolvePiece(def, id);
    if (!p) fail(`unknown piece "${id}"`);
    return p!;
  };
  for (const p of def.customPieces ?? []) {
    if (!/^cp-[a-z0-9]{4,16}$/.test(p.id)) fail(`custom piece id "${p.id}" must look like cp-xxxx`);
    if (p.traits.royal || p.traits.pawn || p.traits.castler) fail(`custom piece "${p.name}" cannot be a king, pawn or castler`);
  }
  const letters = new Set<string>();
  for (const id of def.pieces) {
    const p = piece(id);
    if (!/^[A-Z]$/.test(p.letter)) fail(`piece "${id}" letter must be a single upper-case letter`);
    if (letters.has(p.letter)) fail(`duplicate piece letter "${p.letter}"`);
    letters.add(p.letter);
  }
  if (def.pieces.filter((id) => piece(id).traits.royal).length !== 1) fail('roster needs exactly one royal piece');
  for (const id of def.promotion) {
    if (!def.pieces.includes(id)) fail(`promotion target "${id}" not in roster`);
    const t = piece(id).traits;
    if (t.royal || t.pawn) fail(`cannot promote to "${id}"`);
  }
  if (def.pieces.some((id) => piece(id).traits.pawn) && def.promotion.length === 0) fail('pawns need promotion targets');
  if (def.rules.castling && !def.pieces.some((id) => piece(id).traits.castler === 'rook')) fail('castling needs a rook-type castler');
  if (def.featuredPiece && !def.pieces.includes(def.featuredPiece)) fail('featured piece not in roster');
  const cv = compileVariant(def);
  try {
    Position.fromFen(cv, def.startFen);
  } catch (e) {
    fail(`invalid start position: ${(e as Error).message}`);
  }
}
