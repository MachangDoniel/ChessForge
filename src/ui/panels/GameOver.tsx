import { AdSlot } from '../../monetization/AdSlot';
import { useEffect, useState } from 'react';
import { getAiLevel } from '../../ai/difficulty';
import { play as playSound } from '../../audio/sounds';
import type { GameResult } from '../../engine';
import { levelProgress, masteryStars, type Reward } from '../../progression/progression';
import type { GameConfig } from '../../state/session';
import { Modal } from '../common/Modal';
import { Icon } from '../icons';

export const REASON_TEXT: Record<GameResult['reason'], string> = {
  checkmate: 'by checkmate',
  stalemate: 'by stalemate',
  repetition: 'by threefold repetition',
  'fifty-move': 'by the 50-move rule',
  'insufficient-material': 'by insufficient material',
  timeout: 'on time',
  'timeout-vs-insufficient-material': 'timeout vs insufficient material',
  resignation: 'by resignation',
  agreement: 'by agreement',
};

interface Props {
  result: GameResult;
  config: GameConfig;
  reward: Reward | null;
  onRematch: () => void;
  onReview: () => void;
  onNewGame: () => void;
  onHome: () => void;
}

export function headline(result: GameResult, config: GameConfig) {
  if (result.winner === null) return { title: 'Draw', emoji: '🤝', tone: 'draw' as const };
  if (config.opponent === 'local') return { title: `${result.winner === 0 ? 'White' : 'Black'} wins!`, emoji: '👑', tone: 'win' as const };
  return result.winner === config.humanColor
    ? { title: 'Victory!', emoji: '🏆', tone: 'win' as const }
    : { title: 'Defeat', emoji: '💀', tone: 'loss' as const };
}

function useCountUp(target: number, delay: number, duration = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now() + delay;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / duration));
      setV(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, delay, duration]);
  return v;
}

function XpPanel({ reward, variantId }: { reward: Reward; variantId: string }) {
  const before = levelProgress(reward.before.xp);
  const after = levelProgress(reward.after.xp);
  const leveled = reward.levelAfter > reward.levelBefore;
  const [stage, setStage] = useState(0);
  const lineDelay = 220;
  const linesDone = reward.xpLines.length * lineDelay + 300;
  const gained = useCountUp(reward.xpGained, linesDone);

  useEffect(() => {
    const timers = [
      ...reward.xpLines.map((_, i) => setTimeout(() => playSound('xp'), 300 + i * lineDelay)),
      setTimeout(() => setStage(1), linesDone),
      setTimeout(() => {
        if (leveled) {
          setStage(2);
          playSound('levelup');
        }
      }, linesDone + 1000),
      ...reward.newAchievements.map((_, i) => setTimeout(() => playSound('achievement'), linesDone + 1500 + i * 400)),
    ];
    return () => timers.forEach(clearTimeout);
  }, [reward, leveled, linesDone]);

  const fill = stage === 0 ? before.fraction : leveled ? (stage === 1 ? 1 : after.fraction) : after.fraction;
  const shown = stage === 2 || !leveled ? after : before;
  const stars = masteryStars(reward.after.bestWinLevel[variantId]);

  return (
    <div className="xp-panel">
      <ul className="xp-lines">
        {reward.xpLines.map((l, i) => (
          <li key={i} style={{ animationDelay: `${300 + i * lineDelay}ms` }} className={l.xp < 0 ? 'neg' : ''}>
            <span>{l.label}</span>
            <b>{l.xp > 0 ? '+' : ''}{l.xp} XP</b>
          </li>
        ))}
      </ul>
      <div className="xp-total">+{gained} XP</div>
      <div className="level-row">
        <span className="level-badge">Lv {shown.level}</span>
        <div className="xp-bar"><div className="xp-fill" style={{ width: `${fill * 100}%` }} /></div>
        <span className="rank-title">{shown.rank.icon} {shown.rank.title}</span>
      </div>
      {stage === 2 && <div className="level-up">LEVEL UP! <span>Level {after.level}</span></div>}
      {reward.starsAfter > reward.starsBefore && (
        <div className="stars-earned">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`star ${i < stars ? 'on' : ''} ${i >= reward.starsBefore && i < reward.starsAfter ? 'new' : ''}`}>★</span>
          ))}
          <em>Mastery star earned!</em>
        </div>
      )}
      {reward.newAchievements.length > 0 && (
        <div className="new-achievements">
          {reward.newAchievements.map((a, i) => (
            <div key={a.id} className={`ach-card tier-${a.tier}`} style={{ animationDelay: `${linesDone + 1500 + i * 400}ms` }}>
              <span className="ach-icon">{a.icon}</span>
              <div>
                <b>{a.title}</b>
                <small>{a.description}</small>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function GameOverModal({ result, config, reward, onRematch, onReview, onNewGame, onHome }: Props) {
  const h = headline(result, config);
  const opp = config.opponent === 'ai' ? getAiLevel(config.aiLevel) : null;
  return (
    <Modal open className={`game-over tone-${h.tone}`} onClose={onReview}>
      <div className="go-hero">
        <div className="go-emoji">{h.emoji}</div>
        <h2>{h.title}</h2>
        <p>
          {REASON_TEXT[result.reason]}
          {opp && ` · vs ${opp.avatar} ${opp.name} (Lv ${opp.level})`}
        </p>
      </div>
      {reward && <XpPanel reward={reward} variantId={config.variantId} />}
      <div className="go-actions">
        <button className="btn primary big" onClick={onRematch}><Icon name="restart" /> Rematch</button>
        <div className="go-secondary">
          <button className="btn" onClick={onReview}><Icon name="eye" /> Review</button>
          <button className="btn" onClick={onNewGame}><Icon name="bolt" /> New game</button>
          <button className="btn" onClick={onHome}><Icon name="home" /> Home</button>
        </div>
      </div>
      <AdSlot placement="gameOver" />
    </Modal>
  );
}
