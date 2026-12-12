import { variantClass } from '../themes';
import { useEffect, useMemo, useState } from 'react';
import { useMoveHint } from '../../admin/useMoveHint';
import { isMateScore } from '../../ai/search';
import { getAiLevel } from '../../ai/difficulty';
import { TIME_CONTROL_PRESETS } from '../../clock/chessClock';
import { levelProgress } from '../../progression/progression';
import { useProfile } from '../../state/profile';
import { legalTargets, leaveGame, session, startGame, useSession, type SessionView } from '../../state/session';
import { ANIMATION_MS, useSettings } from '../../state/settings';
import { useUi } from '../../state/ui';
import { Board } from '../board/Board';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Icon, type IconName } from '../icons';
import { Confetti } from '../panels/Confetti';
import { GameOverModal, REASON_TEXT, headline } from '../panels/GameOver';
import { MoveList } from '../panels/MoveList';
import { PlayerBar } from '../panels/PlayerBar';
import { Toast } from '../panels/Toast';
import { PieceGuide, PieceInfoModal } from '../variant/PieceGuide';
import { VariantInfo } from '../variant/VariantInfo';

type Dialog = null | 'resign' | 'restart' | 'info' | 'leave';

function useDerived(view: SessionView) {
  const cv = view.cv;
  return useMemo(() => {
    const captured: [number[], number[]] = [[], []];
    for (const r of view.history.slice(0, view.reviewPly ?? view.history.length)) {
      if (r.captured) captured[r.color].push(Math.abs(r.captured));
    }
    const byValue = (a: number, b: number) => cv.pieces[b].def.value - cv.pieces[a].def.value || a - b;
    captured[0].sort(byValue);
    captured[1].sort(byValue);
    let material = 0;
    for (const p of view.board) if (p) material += (p > 0 ? 1 : -1) * cv.pieces[Math.abs(p)].def.value;
    return { cv, captured, material: Math.round(material / 100) };
  }, [cv, view.history, view.reviewPly, view.board]);
}

export function GameScreen() {
  const view = useSession((s) => s.view)!;
  const settings = useSettings();
  const profile = useProfile((s) => s.profile);
  const progress = useProfile((s) => s.progress);
  const go = useUi((s) => s.go);
  const openSetup = useUi((s) => s.openSetup);
  const openPanel = useUi((s) => s.openPanel);
  const [tab, setTab] = useState<'moves' | 'pieces'>('moves');
  const [pieceInfo, setPieceInfo] = useState<string | null>(null);
  const { cv, captured, material } = useDerived(view);
  const [flipped, setFlipped] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [showResult, setShowResult] = useState(true);
  const s = session();
  const { hint, thinking: hintThinking } = useMoveHint(view, settings.adminUnlocked && settings.moveHints);

  const { config } = view;
  const isAi = config.opponent === 'ai';
  const ai = getAiLevel(config.aiLevel);
  const baseOrientation = isAi ? config.humanColor : settings.autoFlipLocal ? view.turn : 0;
  const orientation = ((baseOrientation + (flipped ? 1 : 0)) % 2) as 0 | 1;
  const playing = view.phase === 'playing';
  const reviewing = view.reviewPly !== null;
  const humanTurn = !isAi || view.turn === config.humanColor;
  const movable = playing && !reviewing && humanTurn && !view.aiThinking ? view.turn : null;
  const lvl = levelProgress(progress.xp);
  const tc = TIME_CONTROL_PRESETS.find((p) => p.id === config.timeControlId);

  useEffect(() => setShowResult(true), [view.result]);

  // Keyboard shortcuts: ←/→ review, F flip, Ctrl/Cmd+Z undo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, .modal')) return;
      const cur = view.reviewPly ?? view.history.length;
      if (e.key === 'ArrowLeft' && !(e.target as HTMLElement)?.closest('.board')) s?.review(cur - 1);
      else if (e.key === 'ArrowRight' && !(e.target as HTMLElement)?.closest('.board')) s?.review(cur + 1);
      else if (e.key === 'f') setFlipped((f) => !f);
      else if (e.key === 'z' && (e.metaKey || e.ctrlKey)) s?.undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s, view.reviewPly, view.history.length]);

  const sideInfo = (side: 0 | 1) => {
    if (isAi && side !== config.humanColor) {
      return { name: ai.name, avatar: ai.avatar, subtitle: `Bot · ${ai.rating}`, isHuman: false };
    }
    if (isAi) return { name: profile.name, avatar: profile.avatar, subtitle: `Lv ${lvl.level} · ${lvl.rank.title}`, isHuman: true };
    return { name: side === 0 ? 'White' : 'Black', avatar: side === 0 ? '⚪' : '⚫', subtitle: 'Pass & Play', isHuman: true };
  };

  const bar = (side: 0 | 1, position: 'top' | 'bottom') => {
    const info = sideInfo(side);
    const adv = side === 0 ? material : -material;
    return (
      <PlayerBar
        cv={cv} {...info} side={side} position={position}
        isTurn={view.phase !== 'over' && view.turn === side && !reviewing}
        thinking={view.aiThinking && view.turn === side}
        captured={captured[side]} advantage={adv} timed={view.timed}
        winner={view.result?.winner === side}
      />
    );
  };

  const rematch = () => startGame({ ...config });
  const won = view.result && view.reward && headline(view.result, config).tone === 'win';

  const control = (icon: IconName, label: string, onClick: () => void, opts: { disabled?: boolean; active?: boolean; danger?: boolean } = {}) => (
    <button className={`ctrl ${opts.active ? 'active' : ''} ${opts.danger ? 'danger' : ''}`} onClick={onClick} disabled={opts.disabled} title={label} aria-label={label}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  );

  const controls = (
    <div className="controls">
      {control('undo', isAi ? 'Takeback' : 'Undo', () => s?.undo(), { disabled: !view.canUndo })}
      {!isAi && control('redo', 'Redo', () => s?.redo(), { disabled: !view.canRedo })}
      {control('flip', 'Flip', () => setFlipped((f) => !f))}
      {view.timed && control(view.phase === 'paused' ? 'play' : 'pause', view.phase === 'paused' ? 'Resume' : 'Pause', () => (view.phase === 'paused' ? s?.resume() : s?.pause()), { disabled: view.phase === 'over', active: view.phase === 'paused' })}
      {control('handshake', 'Draw', () => void s?.offerDraw(), { disabled: !s?.canOfferDraw })}
      {control('flag', 'Resign', () => setDialog('resign'), { disabled: view.phase === 'over', danger: true })}
      {control(settings.sound ? 'sound' : 'mute', 'Sound', () => settings.set({ sound: !settings.sound }), { active: !settings.sound })}
      {control('settings', 'Settings', () => openPanel('settings'))}
    </div>
  );

  return (
    <div className={`game-screen ${variantClass(config.variantId)}`}>
      <header className="game-top">
        <button className="icon-btn ghost" onClick={() => (view.phase === 'over' ? leaveAndGo() : setDialog('leave'))} aria-label="Back to home">
          <Icon name="back" />
        </button>
        <div className="game-title">
          <b>{cv.def.name}</b>
          <small>{isAi ? `vs ${ai.name} · ` : 'Pass & Play · '}{tc?.category === 'Relaxed' ? 'No clock' : tc?.label}</small>
        </div>
        <button className="icon-btn ghost" onClick={() => setDialog('info')} aria-label="How to play"><Icon name="info" /></button>
        <button className="icon-btn ghost" onClick={() => setDialog('restart')} aria-label="Restart"><Icon name="restart" /></button>
      </header>

      <main className="game-main">
        <section className="board-col">
          {bar((orientation ^ 1) as 0 | 1, 'top')}
          <div className="board-wrap">
            <Board
              key={view.gameId}
              cv={cv}
              board={view.board}
              orientation={orientation}
              seq={view.seq}
              animate={view.animate}
              lastMove={view.lastMove}
              checkSquare={view.checkSquare}
              movableColor={movable}
              getTargets={legalTargets}
              onMove={(from, to, promo) => s?.tryMove(from, to, promo)}
              showLegalMoves={settings.showLegalMoves}
              showCoordinates={settings.showCoordinates}
              animationMs={ANIMATION_MS[settings.animation]}
              theme={settings.boardTheme}
              onReadOnlyInteract={() => reviewing && view.phase !== 'over' && s?.review(null)}
              onPieceInfo={setPieceInfo}
              hint={hint}
            />
            {view.phase === 'paused' && (
              <div className="pause-overlay">
                <div className="pause-card">
                  <div className="pause-icon">⏸</div>
                  <b>Game paused</b>
                  <button className="btn primary big" onClick={() => s?.resume()}><Icon name="play" /> Resume</button>
                </div>
              </div>
            )}
            {view.drawOffer !== null && (
              <div className="pause-overlay">
                <div className="pause-card">
                  <div className="pause-icon">🤝</div>
                  <b>{view.drawOffer === 0 ? 'White' : 'Black'} offers a draw</b>
                  <small>{view.drawOffer === 0 ? 'Black' : 'White'}, do you accept?</small>
                  <div className="row">
                    <button className="btn" onClick={() => s?.answerDraw(false)}>Decline</button>
                    <button className="btn primary" onClick={() => s?.answerDraw(true)}>Accept</button>
                  </div>
                </div>
              </div>
            )}
          </div>
          {bar(orientation, 'bottom')}
        </section>

        <aside className="side-col">
          {reviewing && (
            <div className="review-banner">
              <Icon name="eye" size={16} /> Reviewing move {view.reviewPly} of {view.history.length}
              {view.phase !== 'over' && <button className="link" onClick={() => s?.review(null)}>Back to game</button>}
            </div>
          )}
          {view.phase === 'over' && view.result && !showResult && (
            <button className="result-chip" onClick={() => setShowResult(true)}>
              {headline(view.result, config).emoji} {headline(view.result, config).title} · {REASON_TEXT[view.result.reason]}
            </button>
          )}
          {settings.adminUnlocked && settings.moveHints && (hint || hintThinking) && (
            <div className="hint-card">
              {hint ? (
                <>
                  <span>💡 Suggested: <b>{hint.san}</b> <small>({formatScore(hint.score)}, depth {hint.depth})</small></span>
                  <button className="btn primary" onClick={() => s?.tryMove(hint.from, hint.to, hint.promotion)}>Play it</button>
                </>
              ) : <span>💡 Finding the best move…</span>}
            </div>
          )}
          <div className="side-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'moves'} className={tab === 'moves' ? 'active' : ''} onClick={() => setTab('moves')}>Moves</button>
            <button role="tab" aria-selected={tab === 'pieces'} className={tab === 'pieces' ? 'active' : ''} onClick={() => setTab('pieces')}>Pieces</button>
          </div>
          {tab === 'moves'
            ? <MoveList history={view.history} reviewPly={view.reviewPly} onSelect={(p) => s?.review(p)} />
            : <PieceGuide cv={cv} />}
          {controls}
          {view.phase === 'over' && (
            <div className="after-actions">
              <button className="btn primary" onClick={rematch}><Icon name="restart" /> Rematch</button>
              <button className="btn" onClick={() => { leaveAndGo(); openSetup(config.variantId); }}><Icon name="bolt" /> New game</button>
            </div>
          )}
        </aside>
      </main>

      <Toast toast={view.toast} />
      <Confetti fire={won ? view.gameId : 0} />

      {view.phase === 'over' && view.result && showResult && (
        <GameOverModal
          result={view.result}
          config={config}
          reward={view.reward}
          onRematch={rematch}
          onReview={() => setShowResult(false)}
          onNewGame={() => { leaveAndGo(); openSetup(config.variantId); }}
          onHome={leaveAndGo}
        />
      )}
      <ConfirmDialog
        open={dialog === 'resign'} title="Resign this game?" danger confirmLabel="Resign"
        body={isAi ? `${ai.name} will be awarded the win.` : `${view.turn === 0 ? 'White' : 'Black'} resigns.`}
        onConfirm={() => { setDialog(null); s?.resign(); }} onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'restart'} title="Start over?" confirmLabel="Restart"
        body={view.phase === 'over' ? 'Start a fresh game with the same settings.' : 'The current game will be abandoned (it will not count as a loss).'}
        onConfirm={() => { setDialog(null); rematch(); }} onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'leave'} title="Leave the game?" confirmLabel="Leave" cancelLabel="Keep playing"
        body="Your game is saved. You can continue it from the home screen."
        onConfirm={() => { setDialog(null); leaveAndGo(); }} onCancel={() => setDialog(null)}
      />
      <PieceInfoModal piece={pieceInfo ? cv.pieces.slice(1).find((p) => p.def.id === pieceInfo)?.def ?? null : null} geometry={cv.def.geometry} onClose={() => setPieceInfo(null)} />
      <VariantInfo variant={cv.def} open={dialog === 'info'} onClose={() => setDialog(null)} />
    </div>
  );

  function leaveAndGo() {
    leaveGame();
    go('home');
  }
}

function formatScore(cp: number): string {
  if (isMateScore(cp)) return cp > 0 ? 'forced mate' : 'mated soon';
  const pawns = cp / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;
}
