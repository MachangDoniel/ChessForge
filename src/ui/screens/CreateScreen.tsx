import { useState } from 'react';
import { usePro } from '../../monetization/purchases';
import { shareLink, useCustom } from '../../state/custom';
import { useUi } from '../../state/ui';
import { buildPiece, type CustomPieceSpec } from '../../variants/custom';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Icon } from '../icons';
import { PieceIcon } from '../pieces/PieceSvg';
import { PieceEditor } from './PieceEditor';

/** "Create": your own pieces and game setups (Pro). Shared games you received are playable by everyone. */
export function CreateScreen() {
  const { pieces, variants, deletePiece, deleteVariant } = useCustom();
  const isPro = usePro((s) => s.isPro);
  const { openPanel, editSetup, openSetup, go, notify } = useUi();
  const [editingPiece, setEditingPiece] = useState<CustomPieceSpec | 'new' | null>(null);
  const [confirm, setConfirm] = useState<null | { kind: 'piece' | 'game'; id: string; name: string }>(null);

  const needPro = (fn: () => void) => (isPro ? fn() : openPanel('pro'));
  const share = async (id: string) => {
    const def = variants.find((v) => v.id === id)!;
    const url = shareLink(def);
    try {
      await navigator.clipboard.writeText(url);
      notify('Link copied. Anyone with it can play your game.');
    } catch {
      notify(url);
    }
  };

  return (
    <div className="create">
      <header className="create-head">
        <h1><Icon name="wand" /> Create</h1>
        <p className="muted">Invent pieces, set up your own battles and share them as a link.</p>
        {!isPro && (
          <button className="pro-banner" onClick={() => openPanel('pro')}>
            <Icon name="lock" />
            <span><b>Creating is a Pro feature</b><small>You can still play games other people share with you.</small></span>
          </button>
        )}
      </header>

      <section className="create-section">
        <div className="cs-head">
          <h2>My pieces</h2>
          <button className="btn primary" onClick={() => needPro(() => setEditingPiece('new'))}><Icon name="plus" /> New piece</button>
        </div>
        {pieces.length === 0 && <p className="muted">No pieces yet. A piece is a mix of simple moves: slide straight, slide diagonally, step, or jump.</p>}
        <div className="card-grid">
          {pieces.map((spec) => {
            let def;
            try { def = buildPiece(spec); } catch { return null; }
            return (
              <div key={spec.id} className="mini-card">
                <PieceIcon def={def} color={0} className="mc-icon" />
                <div className="mc-text"><b>{def.name}</b><small>{def.description}</small></div>
                <div className="mc-actions">
                  <button className="icon-btn ghost" aria-label={`Edit ${def.name}`} onClick={() => needPro(() => setEditingPiece(spec))}><Icon name="edit" /></button>
                  <button className="icon-btn ghost" aria-label={`Delete ${def.name}`} onClick={() => setConfirm({ kind: 'piece', id: spec.id, name: def.name })}><Icon name="trash" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="create-section">
        <div className="cs-head">
          <h2>My games</h2>
          <button className="btn primary" onClick={() => needPro(() => editSetup(null))}><Icon name="plus" /> New setup</button>
        </div>
        {variants.length === 0 && <p className="muted">No games yet. Place any pieces (yours included) on the board, pick the rules, and play it against the computer or a friend.</p>}
        <div className="card-grid">
          {variants.map((v) => (
            <div key={v.id} className="mini-card v-custom">
              <PieceIcon def={v.customPieces?.[0] ?? { id: 'king', letter: 'K' }} color={0} className="mc-icon" />
              <div className="mc-text"><b>{v.name}</b><small>{v.tagline}</small></div>
              <div className="mc-actions">
                <button className="btn primary sm" onClick={() => { go('home'); openSetup(v.id); }}>Play</button>
                <button className="icon-btn ghost" aria-label={`Share ${v.name}`} onClick={() => void share(v.id)}><Icon name="share" /></button>
                <button className="icon-btn ghost" aria-label={`Edit ${v.name}`} onClick={() => needPro(() => editSetup(v.id))}><Icon name="edit" /></button>
                <button className="icon-btn ghost" aria-label={`Delete ${v.name}`} onClick={() => setConfirm({ kind: 'game', id: v.id, name: v.name })}><Icon name="trash" /></button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {editingPiece && <PieceEditor initial={editingPiece === 'new' ? null : editingPiece} onClose={() => setEditingPiece(null)} />}
      <ConfirmDialog
        open={confirm !== null} danger confirmLabel="Delete" title={`Delete ${confirm?.name}?`}
        body={confirm?.kind === 'piece' ? 'Games you already saved keep their own copy of this piece.' : 'This removes the game from this browser.'}
        onConfirm={() => { if (confirm) (confirm.kind === 'piece' ? deletePiece : deleteVariant)(confirm.id); setConfirm(null); }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
