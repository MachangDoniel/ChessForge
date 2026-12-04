import type { CompiledVariant } from '../../engine';
import { PieceSvg } from '../pieces/PieceSvg';
import { Clock } from './Clock';

interface Props {
  cv: CompiledVariant;
  name: string;
  avatar: string;
  subtitle: string;
  side: 0 | 1;
  isTurn: boolean;
  thinking: boolean;
  /** Codes of enemy pieces this player has captured. */
  captured: number[];
  advantage: number;
  timed: boolean;
  isHuman: boolean;
  position: 'top' | 'bottom';
  winner?: boolean;
}

export function PlayerBar(p: Props) {
  const enemy = (p.side ^ 1) as 0 | 1;
  return (
    <div className={`player-bar ${p.position} ${p.isTurn ? 'turn' : ''} ${p.winner ? 'winner' : ''}`}>
      <div className={`avatar side-${p.side}`}>
        <span>{p.avatar}</span>
        {p.thinking && <span className="thinking-dots" aria-label="thinking"><i /><i /><i /></span>}
      </div>
      <div className="player-info">
        <div className="player-name">
          {p.name}
          <span className="player-sub">{p.subtitle}</span>
        </div>
        <div className="captured" aria-label="Captured pieces">
          {p.captured.map((code, i) => (
            <span key={i} className={`cap ${i > 0 && p.captured[i - 1] === code ? 'stack' : ''}`}>
              <PieceSvg pieceId={p.cv.pieces[code].def.id} color={enemy} />
            </span>
          ))}
          {p.advantage > 0 && <span className="advantage">+{p.advantage}</span>}
        </div>
      </div>
      {p.timed && <Clock side={p.side} active={p.isTurn} warnSound={p.isHuman} />}
    </div>
  );
}
