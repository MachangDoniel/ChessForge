import { variantClass } from '../themes';
import { resolvePiece, type VariantDefinition } from '../../engine';
import { useSettings } from '../../state/settings';
import { Modal } from '../common/Modal';
import { PieceIcon } from '../pieces/PieceSvg';
import { MoveLegend } from './PieceGuide';
import { MovementDiagram } from './MovementDiagram';

export function VariantInfo({ variant, open, onClose, onPlay }: { variant: VariantDefinition; open: boolean; onClose: () => void; onPlay?: () => void }) {
  const theme = useSettings((s) => s.boardTheme);
  const featured = variant.featuredPiece ? resolvePiece(variant, variant.featuredPiece) ?? null : null;
  return (
    <Modal open={open} onClose={onClose} title={variant.name} className={`variant-info ${variantClass(variant.id)}`}>
      <p className="vi-tagline">{variant.tagline}</p>
      {featured && (
        <div className="vi-feature">
          <div className="vi-feature-text">
            <div className="vi-new">NEW PIECE</div>
            <h3>
              <PieceIcon def={featured} color={0} className="vi-icon" /> The {featured.name}
            </h3>
            <p>{featured.description}</p>
            <MoveLegend piece={featured} />
          </div>
          <MovementDiagram piece={featured} geometry={variant.geometry} theme={theme} />
        </div>
      )}
      <div className="vi-rules">
        {variant.instructions.map((b) => (
          <div key={b.heading} className="vi-rule">
            <h4>{b.heading}</h4>
            <p>{b.body}</p>
          </div>
        ))}
      </div>
      <h4 className="vi-roster-title">Your army</h4>
      <div className="vi-roster">
        {variant.pieces.map((id) => {
          const p = resolvePiece(variant, id)!;
          return (
            <div key={id} className={`vi-piece ${id === variant.featuredPiece ? 'featured' : ''}`} title={p.description}>
              <PieceIcon def={p} color={0} />
              <b>{p.name}</b>
              <small>{p.value ? `${Math.round(p.value / 100)} pts` : '—'}</small>
            </div>
          );
        })}
      </div>
      {onPlay && (
        <button className="btn primary big block" onClick={onPlay}>
          Got it, let's play!
        </button>
      )}
    </Modal>
  );
}
