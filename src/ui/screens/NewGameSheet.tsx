import { variantClass } from '../themes';
import { useState } from 'react';
import { AI_LEVELS } from '../../ai/difficulty';
import { play as playSound } from '../../audio/sounds';
import { TIME_CONTROL_PRESETS } from '../../clock/chessClock';
import { masteryStars, MASTERY_THRESHOLDS } from '../../progression/progression';
import { useProfile } from '../../state/profile';
import { startGame } from '../../state/session';
import { configFromSetup, useUi, type LastSetup } from '../../state/ui';
import { getVariant } from '../../variants';
import { Modal } from '../common/Modal';
import { Icon } from '../icons';
import { PIECES, resolvePiece } from '../../engine';
import { PieceIcon, PieceSvg } from '../pieces/PieceSvg';
import { VariantInfo } from '../variant/VariantInfo';

export function NewGameSheet({ variantId, onClose }: { variantId: string; onClose: () => void }) {
  const variant = getVariant(variantId);
  const { lastSetup, rememberSetup, seenVariants, markSeen, go } = useUi();
  const bestWin = useProfile((s) => s.progress.bestWinLevel[variantId] ?? 0);
  const [setup, setSetup] = useState<LastSetup>(lastSetup);
  const [showInfo, setShowInfo] = useState(false);
  const patch = (p: Partial<LastSetup>) => {
    playSound('click');
    setSetup((s) => ({ ...s, ...p }));
  };
  const bot = AI_LEVELS[setup.aiLevel - 1];

  const launch = () => {
    rememberSetup(setup);
    markSeen(variantId);
    startGame(configFromSetup(variantId, setup));
    onClose();
    go('game');
  };
  const play = () => (seenVariants.includes(variantId) ? launch() : setShowInfo(true));

  return (
    <>
      <Modal open onClose={onClose} className={`setup ${variantClass(variantId)}`}>
        <div className="setup-head">
          <span className="setup-piece"><PieceIcon def={resolvePiece(variant, variant.featuredPiece ?? 'queen') ?? PIECES.queen} color={0} /></span>
          <div>
            <h2>{variant.name}</h2>
            <p>{variant.tagline}</p>
            <button className="link" onClick={() => setShowInfo(true)}><Icon name="info" size={16} /> How to play</button>
          </div>
        </div>

        <div className="setup-tabs" role="tablist">
          <button role="tab" aria-selected={setup.opponent === 'ai'} className={setup.opponent === 'ai' ? 'active' : ''} onClick={() => patch({ opponent: 'ai' })}>
            <Icon name="cpu" /> vs Computer
          </button>
          <button role="tab" aria-selected={setup.opponent === 'local'} className={setup.opponent === 'local' ? 'active' : ''} onClick={() => patch({ opponent: 'local' })}>
            <Icon name="users" /> Pass & Play
          </button>
        </div>

        {setup.opponent === 'ai' ? (
          <>
            <h3 className="setup-label">Opponent</h3>
            <div className="bot-row">
              {AI_LEVELS.map((l) => {
                const star = MASTERY_THRESHOLDS.indexOf(l.level as 2 | 4 | 6);
                return (
                  <button key={l.level} className={`bot ${setup.aiLevel === l.level ? 'active' : ''} ${bestWin >= l.level ? 'beaten' : ''}`} onClick={() => patch({ aiLevel: l.level })} aria-label={`${l.name}, level ${l.level}`}>
                    <span className="bot-avatar">{l.avatar}</span>
                    <span className="bot-lv">Lv {l.level}</span>
                    {star >= 0 && <span className={`bot-star ${masteryStars(bestWin) > star ? 'on' : ''}`} title="Mastery star">★</span>}
                    {bestWin >= l.level && <span className="bot-check">✓</span>}
                  </button>
                );
              })}
            </div>
            <div className="bot-card">
              <span className="bot-avatar big">{bot.avatar}</span>
              <div>
                <b>{bot.name}</b> <span className="muted">· ~{bot.rating}</span>
                <p>{bot.blurb}</p>
              </div>
            </div>
            <h3 className="setup-label">Play as</h3>
            <div className="color-pick">
              {(['white', 'random', 'black'] as const).map((c) => (
                <button key={c} className={`color-opt ${setup.color === c ? 'active' : ''}`} onClick={() => patch({ color: c })}>
                  {c === 'random' ? <span className="dice">🎲</span> : <PieceSvg pieceId="king" color={c === 'white' ? 0 : 1} />}
                  <span>{c[0].toUpperCase() + c.slice(1)}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="local-hint">Two players, one device. Take turns making moves. Flip the board anytime or enable auto-flip in settings.</p>
        )}

        <h3 className="setup-label">Time control</h3>
        <div className="tc-grid">
          {TIME_CONTROL_PRESETS.map((t) => (
            <button key={t.id} className={`tc ${setup.timeControlId === t.id ? 'active' : ''}`} onClick={() => patch({ timeControlId: t.id })}>
              <b>{t.label}</b>
              <small>{t.category}</small>
            </button>
          ))}
        </div>

        <button className="btn primary big block play-btn" onClick={play}>
          {setup.opponent === 'ai' ? `Play vs ${bot.name}` : 'Start Pass & Play'}
        </button>
      </Modal>
      <VariantInfo
        variant={variant}
        open={showInfo}
        onClose={() => setShowInfo(false)}
        onPlay={() => { setShowInfo(false); launch(); }}
      />
    </>
  );
}
