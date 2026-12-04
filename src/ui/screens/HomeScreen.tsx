import { useMemo, useState } from 'react';
import { getAiLevel } from '../../ai/difficulty';
import { play as playSound } from '../../audio/sounds';
import { Position } from '../../engine';
import { AdSlot } from '../../monetization/AdSlot';
import { usePro } from '../../monetization/purchases';
import { levelProgress, masteryStars } from '../../progression/progression';
import { useCustom } from '../../state/custom';
import { useProfile } from '../../state/profile';
import { resumeSavedGame, useSession } from '../../state/session';
import { useSettings } from '../../state/settings';
import { useUi } from '../../state/ui';
import { VARIANTS, getCompiledVariant, getVariant } from '../../variants';
import { Board } from '../board/Board';
import { Icon } from '../icons';
import { PieceIcon, PieceSvg } from '../pieces/PieceSvg';
import { variantClass } from '../themes';
import { NewGameSheet } from './NewGameSheet';

const noTargets = () => new Map();
const noop = () => {};

/** Start position of a variant, for the preview board. */
function useStartBoard(variantId: string) {
  return useMemo(() => {
    const cv = getCompiledVariant(variantId);
    return { cv, board: Position.fromFen(cv, cv.def.startFen).board };
  }, [variantId]);
}

export function HomeScreen() {
  const profile = useProfile((s) => s.profile);
  const progress = useProfile((s) => s.progress);
  const saved = useSession((s) => s.savedGame);
  const settings = useSettings();
  const { setupFor, openSetup, go, openPanel } = useUi();
  const [hovered, setPreview] = useState(VARIANTS[0].id);
  const myGames = useCustom((s) => s.variants);
  // Falls back to Classic if the previewed game was deleted.
  const preview = [...VARIANTS, ...myGames].some((v) => v.id === hovered) ? hovered : VARIANTS[0].id;
  const { cv, board } = useStartBoard(preview);
  const lvl = levelProgress(progress.xp);
  const unlocked = Object.keys(progress.achievements).length;
  const isPro = usePro((s) => s.isPro);

  const resume = () => {
    if (resumeSavedGame()) go('game');
  };

  return (
    <div className="home">
      <section className="home-board" aria-label={`${cv.def.name} starting position`}>
        <div className="home-board-bar">
          <span className="avatar sm">🤖</span>
          <b>Opponent</b>
        </div>
        <Board
          cv={cv} board={board} orientation={0} seq={0} animate={[]} lastMove={null} checkSquare={null}
          movableColor={null} getTargets={noTargets} onMove={noop} showLegalMoves={false}
          showCoordinates={settings.showCoordinates} animationMs={0} theme={settings.boardTheme}
        />
        <div className="home-board-bar">
          <span className="avatar sm">{profile.avatar}</span>
          <b>{profile.name}</b>
          <span className="level-badge sm">Lv {lvl.level}</span>
        </div>
      </section>

      <section className="home-panel">
        <header className="panel-head">
          <h1><Icon name="bolt" /> Play</h1>
          <button className="profile-chip" onClick={() => openPanel('trophies')} aria-label="Profile and trophies">
            <span className="pc-text">
              <b>{profile.name}</b>
              <span className="pc-level">
                <span className="xp-bar sm"><span className="xp-fill" style={{ width: `${lvl.fraction * 100}%` }} /></span>
                <small>{lvl.rank.title}</small>
              </span>
            </span>
          </button>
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

        <h2 className="panel-label">Choose a mode</h2>
        <div className="variant-list">
          {VARIANTS.map((v) => {
            const stats = progress.stats[v.id];
            const stars = masteryStars(progress.bestWinLevel[v.id]);
            return (
              <button
                key={v.id}
                className={`variant-card v-${v.id}${preview === v.id ? ' previewing' : ''}`}
                onClick={() => { playSound('click'); openSetup(v.id); }}
                onPointerEnter={() => setPreview(v.id)}
                onFocus={() => setPreview(v.id)}
              >
                <span className="vc-piece"><PieceSvg pieceId={v.featuredPiece ?? 'queen'} color={0} /></span>
                <span className="vc-body">
                  <b className="vc-name">{v.name}</b>
                  <span className="vc-tag">{v.tagline}</span>
                </span>
                <span className="vc-side">
                  <span className="stars" aria-label={`${stars} of 3 mastery stars`}>
                    {[0, 1, 2].map((s) => <span key={s} className={`star ${s < stars ? 'on' : ''}`}>★</span>)}
                  </span>
                  {stats && <span className="vc-record">{stats.wins}W · {stats.draws}D · {stats.losses}L</span>}
                </span>
              </button>
            );
          })}
        </div>

        {myGames.length > 0 && (
          <>
            <h2 className="panel-label">My games</h2>
            <div className="variant-list">
              {myGames.map((v) => (
                <button
                  key={v.id}
                  className={`variant-card ${variantClass(v.id)}${preview === v.id ? ' previewing' : ''}`}
                  onClick={() => { playSound('click'); openSetup(v.id); }}
                  onPointerEnter={() => setPreview(v.id)}
                  onFocus={() => setPreview(v.id)}
                >
                  <span className="vc-piece"><PieceIcon def={v.customPieces?.[0] ?? { id: 'king', letter: 'K' }} color={0} /></span>
                  <span className="vc-body">
                    <b className="vc-name">{v.name}</b>
                    <span className="vc-tag">{v.tagline}</span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        <button className="btn primary huge" onClick={() => { playSound('click'); openSetup(preview); }}>
          Play {getVariant(preview).name}
        </button>

        {!isPro && (
          <button className="pro-banner" onClick={() => openPanel('pro')}>
            <PieceSvg pieceId="amazon" color={0} set="regal" />
            <span><b>Go Pro</b><small>Create your own pieces, setups and board styles.</small></span>
          </button>
        )}
        <AdSlot placement="home" />

        <footer className="home-foot">
          <span>{progress.gamesPlayed} games</span>
          <span>Best streak {progress.streak.best}</span>
          <button className="link" onClick={() => openPanel('trophies')}>{unlocked} achievements</button>
        </footer>
      </section>

      {setupFor && <NewGameSheet variantId={setupFor} onClose={() => openSetup(null)} />}
    </div>
  );
}
