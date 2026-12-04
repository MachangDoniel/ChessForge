import { useState } from 'react';
import { getAiLevel } from '../../ai/difficulty';
import { play as playSound } from '../../audio/sounds';
import { levelProgress, masteryStars } from '../../progression/progression';
import { useProfile } from '../../state/profile';
import { resumeSavedGame, useSession } from '../../state/session';
import { useUi } from '../../state/ui';
import { VARIANTS, getVariant } from '../../variants';
import { Icon } from '../icons';
import { PieceSvg } from '../pieces/PieceSvg';
import { SettingsPanel } from '../panels/SettingsPanel';
import { NewGameSheet } from './NewGameSheet';
import { TrophyRoom } from './TrophyRoom';

const DIFFICULTY_ICON: Record<string, string> = { Familiar: '🌱', Moderate: '🔥', Wild: '🌪️' };

export function HomeScreen() {
  const profile = useProfile((s) => s.profile);
  const progress = useProfile((s) => s.progress);
  const saved = useSession((s) => s.savedGame);
  const { setupFor, openSetup, go } = useUi();
  const [panel, setPanel] = useState<null | 'settings' | 'trophies'>(null);
  const lvl = levelProgress(progress.xp);
  const unlocked = Object.keys(progress.achievements).length;

  const resume = () => {
    if (resumeSavedGame()) go('game');
  };

  return (
    <div className="home">
      <header className="home-top">
        <div className="logo">
          <span className="logo-mark"><PieceSvg pieceId="amazon" color={0} /></span>
          <span className="logo-text">Chess<b>Forge</b></span>
        </div>
        <div className="home-actions">
          <button className="profile-chip" onClick={() => setPanel('trophies')} aria-label="Profile and trophies">
            <span className="avatar sm">{profile.avatar}</span>
            <span className="pc-text">
              <b>{profile.name}</b>
              <span className="pc-level">
                <span className="level-badge sm">Lv {lvl.level}</span>
                <span className="xp-bar sm"><span className="xp-fill" style={{ width: `${lvl.fraction * 100}%` }} /></span>
              </span>
            </span>
          </button>
          <button className="icon-btn" onClick={() => setPanel('trophies')} aria-label="Trophies">
            <Icon name="trophy" />
            {unlocked > 0 && <span className="badge-count">{unlocked}</span>}
          </button>
          <button className="icon-btn" onClick={() => setPanel('settings')} aria-label="Settings"><Icon name="settings" /></button>
        </div>
      </header>

      {saved && (
        <button className="continue-banner" onClick={resume}>
          <span className="cb-icon"><Icon name="play" /></span>
          <span className="cb-text">
            <b>Continue your game</b>
            <small>
              {getVariant(saved.config.variantId).name} · {saved.config.opponent === 'ai' ? `vs ${getAiLevel(saved.config.aiLevel).name}` : 'Pass & Play'} · move {Math.floor(saved.moves.length / 2) + 1}
            </small>
          </span>
          <Icon name="next" />
        </button>
      )}

      <section className="hero">
        <h1>Choose your battlefield</h1>
        <p>Four modes. New pieces. One rule: checkmate the king.</p>
      </section>

      <section className="variant-grid">
        {VARIANTS.map((v, i) => {
          const stats = progress.stats[v.id];
          const stars = masteryStars(progress.bestWinLevel[v.id]);
          const featured = v.featuredPiece ?? 'queen';
          return (
            <button
              key={v.id}
              className={`variant-card v-${v.id}`}
              style={{ animationDelay: `${i * 80}ms` }}
              onClick={() => { playSound('click'); openSetup(v.id); }}
              onPointerEnter={() => playSound('select')}
            >
              <span className="vc-glow" />
              <span className="vc-piece"><PieceSvg pieceId={featured} color={0} /></span>
              <span className="vc-body">
                <span className="vc-diff">{DIFFICULTY_ICON[v.difficulty]} {v.difficulty}</span>
                <b className="vc-name">{v.name}</b>
                <span className="vc-tag">{v.tagline}</span>
                <span className="vc-foot">
                  <span className="stars" aria-label={`${stars} of 3 mastery stars`}>
                    {[0, 1, 2].map((s) => <span key={s} className={`star ${s < stars ? 'on' : ''}`}>★</span>)}
                  </span>
                  {stats && <span className="vc-record">{stats.wins}W · {stats.draws}D · {stats.losses}L</span>}
                </span>
              </span>
              <span className="vc-play">PLAY</span>
            </button>
          );
        })}
      </section>

      <footer className="home-foot">
        <span>🎮 {progress.gamesPlayed} games</span>
        <span>🔥 Best streak {progress.streak.best}</span>
        <span>🏅 {unlocked} achievements</span>
      </footer>

      {setupFor && <NewGameSheet variantId={setupFor} onClose={() => openSetup(null)} />}
      <SettingsPanel open={panel === 'settings'} onClose={() => setPanel(null)} />
      <TrophyRoom open={panel === 'trophies'} onClose={() => setPanel(null)} />
    </div>
  );
}
