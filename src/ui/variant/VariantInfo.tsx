import { PIECES, type VariantDefinition } from '../../engine';
import { useSettings } from '../../state/settings';
import { Modal } from '../common/Modal';
import { PieceSvg } from '../pieces/PieceSvg';
import { MovementDiagram } from './MovementDiagram';

const PART_LABEL: Record<string, [string, string]> = {
  amazon: ['Queen moves', 'Knight jumps'],
  archbishop: ['Bishop moves', 'Knight jumps'],
  chancellor: ['Rook moves', 'Knight jumps'],
};

export function VariantInfo({ variant, open, onClose, onPlay }: { variant: VariantDefinition; open: boolean; onClose: () => void; onPlay?: () => void }) {
  const theme = useSettings((s) => s.boardTheme);
  const featured = variant.featuredPiece ? PIECES[variant.featuredPiece] : null;
  return (
    <Modal open={open} onClose={onClose} title={variant.name} className={`variant-info v-${variant.id}`}>
      <p className="vi-tagline">{variant.tagline}</p>
      {featured && (
        <div className="vi-feature">
          <div className="vi-feature-text">
            <div className="vi-new">NEW PIECE</div>
            <h3>
              <PieceSvg pieceId={featured.id} color={0} className="vi-icon" /> The {featured.name}
            </h3>
            <p>{featured.description}</p>
            <div className="vi-legend">
              <span><i className="mini-mark part-a" /> {PART_LABEL[featured.id]?.[0] ?? 'Moves'}</span>
              <span><i className="mini-mark part-b" /> {PART_LABEL[featured.id]?.[1] ?? 'Jumps'}</span>
            </div>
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
          const p = PIECES[id];
          return (
            <div key={id} className={`vi-piece ${id === variant.featuredPiece ? 'featured' : ''}`} title={p.description}>
              <PieceSvg pieceId={id} color={0} />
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
