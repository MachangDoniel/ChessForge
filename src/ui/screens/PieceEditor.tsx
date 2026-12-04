import { useMemo, useState } from 'react';
import { STANDARD_GEOMETRY, type PieceDefinition } from '../../engine';
import { newId, useCustom } from '../../state/custom';
import { useSettings } from '../../state/settings';
import { FREE_LETTERS, MOVE_BLOCKS, PIECE_LOOKS, buildPiece, type CustomPieceSpec, type PieceBlockSpec } from '../../variants/custom';
import { Modal } from '../common/Modal';
import { PieceIcon, PieceSvg } from '../pieces/PieceSvg';
import { MoveLegend } from '../variant/PieceGuide';
import { MovementDiagram } from '../variant/MovementDiagram';

/** Make or edit a custom piece: name, letter, look and how it moves, with a live preview. */
export function PieceEditor({ initial, onClose }: { initial: CustomPieceSpec | null; onClose: () => void }) {
  const savePiece = useCustom((s) => s.savePiece);
  const myPieces = useCustom((s) => s.pieces);
  const taken = myPieces.filter((p) => p.id !== initial?.id).map((p) => p.letter);
  const theme = useSettings((s) => s.boardTheme);
  const [spec, setSpec] = useState<CustomPieceSpec>(
    initial ?? { id: newId('cp'), name: '', letter: FREE_LETTERS.find((l) => !taken.includes(l)) ?? 'D', look: 'knight', blocks: [{ block: 'knight' }] },
  );
  const patch = (p: Partial<CustomPieceSpec>) => setSpec((s) => ({ ...s, ...p }));

  // The preview works even before the piece has a name.
  const preview = useMemo((): { piece: PieceDefinition | null; error: string | null } => {
    try {
      return { piece: buildPiece({ ...spec, name: spec.name.trim().length >= 2 ? spec.name : 'Preview' }), error: null };
    } catch (e) {
      return { piece: null, error: (e as Error).message };
    }
  }, [spec]);

  const block = (id: string) => spec.blocks.find((b) => b.block === id);
  const toggle = (id: string) =>
    patch({ blocks: block(id) ? spec.blocks.filter((b) => b.block !== id) : [...spec.blocks, { block: id }] });
  const setRange = (id: string, range: number | undefined) =>
    patch({ blocks: spec.blocks.map((b): PieceBlockSpec => (b.block === id ? { block: id, range } : b)) });

  const [error, setError] = useState<string | null>(null);
  const save = () => {
    try {
      savePiece(spec);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal open onClose={onClose} title={initial ? 'Edit piece' : 'New piece'} className="editor piece-editor">
      <div className="pe-grid">
        <div className="pe-form">
          <label className="field">
            <span>Name</span>
            <input value={spec.name} maxLength={20} placeholder="e.g. Dragon" onChange={(e) => patch({ name: e.target.value })} />
          </label>

          <div className="field">
            <span>Letter (used in move notation)</span>
            <div className="chip-row">
              {FREE_LETTERS.map((l) => (
                <button key={l} className={`chip${spec.letter === l ? ' active' : ''}`} disabled={taken.includes(l)} onClick={() => patch({ letter: l })}>{l}</button>
              ))}
            </div>
          </div>

          <div className="field">
            <span>Look</span>
            <div className="chip-row">
              {PIECE_LOOKS.map((look) => (
                <button key={look} className={`chip look${spec.look === look ? ' active' : ''}`} onClick={() => patch({ look })} aria-label={look}>
                  <PieceSvg pieceId={`cp-look-${look}`} look={look} letter={spec.letter} color={0} />
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span>How it moves (pick any mix)</span>
            <div className="block-list">
              {MOVE_BLOCKS.map((mb) => {
                const on = block(mb.id);
                return (
                  <div key={mb.id} className={`block-row${on ? ' on' : ''}`}>
                    <label>
                      <input type="checkbox" checked={!!on} onChange={() => toggle(mb.id)} />
                      <b>{mb.label}</b>
                    </label>
                    {mb.ranged && on && (
                      <select value={on.range ?? ''} onChange={(e) => setRange(mb.id, e.target.value ? Number(e.target.value) : undefined)} aria-label={`${mb.label} range`}>
                        <option value="">any distance</option>
                        {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>up to {n}</option>)}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="pe-preview">
          {preview.piece ? (
            <>
              <div className="pe-title">
                <PieceIcon def={preview.piece} color={0} className="pe-icon" />
                <div>
                  <b>{spec.name.trim() || 'Your piece'}</b>
                  <small>Worth about {Math.round(preview.piece.value / 100)} points</small>
                </div>
              </div>
              <MovementDiagram piece={preview.piece} geometry={STANDARD_GEOMETRY} theme={theme} />
              <p className="pe-desc">{preview.piece.description}</p>
              <MoveLegend piece={preview.piece} />
            </>
          ) : (
            <p className="muted">{preview.error}</p>
          )}
        </div>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="editor-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={save} disabled={!preview.piece}>Save piece</button>
      </div>
    </Modal>
  );
}
