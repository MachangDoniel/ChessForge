import { useEffect, useMemo, useRef, useState } from 'react';
import { play as playSound } from '../../audio/sounds';
import { TIME_CONTROL_PRESETS, formatClock } from '../../clock/chessClock';
import { Game, moveTo, moveToUci, type Color, type Move } from '../../engine';
import { inviteLink, leaveRoom, sendOnline, useOnline } from '../../net/online';
import type { RoomSnapshot } from '../../net/protocol';
import { ANIMATION_MS, useSettings } from '../../state/settings';
import { useUi } from '../../state/ui';
import { getCompiledVariant } from '../../variants';
import { Board } from '../board/Board';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Icon } from '../icons';
import { REASON_TEXT } from '../panels/GameOver';
import { MoveList } from '../panels/MoveList';
import { PlayerBar } from '../panels/PlayerBar';
import { variantClass } from '../themes';
import { PieceGuide, PieceInfoModal } from '../variant/PieceGuide';

/** Counts down between server updates; the server stays the judge of time. */
function OnlineClock({ state, side, receivedAt, turn }: { state: RoomSnapshot; side: Color; receivedAt: number; turn: Color }) {
  const ref = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const running = state.clockRunning && turn === side;
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const base = state.clock?.[side] ?? 0;
      const ms = running ? Math.max(0, base - (performance.now() - receivedAt)) : base;
      if (ref.current) ref.current.textContent = formatClock(ms);
      box.current?.classList.toggle('low', ms < 20_000);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [state, side, receivedAt, running]);
  return <div ref={box} className={`clock${running ? ' active' : ''}`}><span ref={ref} /></div>;
}

export function OnlineGameScreen() {
  const { state, receivedAt, status, error, pending, code } = useOnline();
  const settings = useSettings();
  const go = useUi((s) => s.go);
  const notify = useUi((s) => s.notify);
  const [flipped, setFlipped] = useState(false);
  const [tab, setTab] = useState<'moves' | 'chat' | 'pieces'>('moves');
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [pieceInfo, setPieceInfo] = useState<string | null>(null);
  const [chat, setChat] = useState('');

  const game = useMemo(() => {
    if (!state) return null;
    const cv = getCompiledVariant(state.variantId);
    const moves = pending ? [...state.moves, pending] : [...state.moves];
    try {
      return new Game(cv, state.startFen, moves);
    } catch {
      return new Game(cv, state.startFen, [...state.moves]);
    }
  }, [state, pending]);

  // Sounds for the opponent's moves and the end of the game.
  const lastLen = useRef(0);
  useEffect(() => {
    if (!game) return;
    const len = game.history.length;
    if (len > lastLen.current) {
      const rec = game.history[len - 1];
      playSound(rec.check ? 'check' : rec.captured ? 'capture' : 'move');
    }
    lastLen.current = len;
  }, [game]);
  const resultSeen = useRef<string | null>(null);
  useEffect(() => {
    if (!state?.result) return;
    const key = `${state.round}`;
    if (resultSeen.current === key) return;
    resultSeen.current = key;
    playSound(state.result.winner === null ? 'draw' : state.result.winner === state.you ? 'win' : 'lose');
  }, [state?.result, state?.round, state?.you]);
  useEffect(() => setReviewPly(null), [state?.round]);

  if (!state || !game) {
    return (
      <div className="online-wait">
        <div className="pause-card">
          <b>{status === 'error' ? 'Could not open the game' : 'Connecting…'}</b>
          {error && <p className="form-error">{error}</p>}
          <button className="btn" onClick={() => { leaveRoom(); go('online'); }}>Back</button>
        </div>
      </div>
    );
  }

  const cv = game.cv;
  const you = state.you;
  const turn = game.turn;
  const bothSeated = !!state.players[0] && !!state.players[1];
  const playing = !state.result && bothSeated;
  const orientation = (((you ?? 0) + (flipped ? 1 : 0)) % 2) as Color;
  const reviewing = reviewPly !== null && reviewPly < game.history.length;
  const board = reviewing ? game.boardAt(reviewPly) : game.board;
  const movable = playing && !reviewing && you !== null && turn === you && !pending ? you : null;
  const last = reviewing ? game.history[reviewPly - 1] : game.lastMove;
  const tc = TIME_CONTROL_PRESETS.find((p) => p.id === state.timeControlId);

  const targets = (from: number) => {
    const out = new Map<number, Move[]>();
    for (const m of game.movesFrom(from)) out.set(moveTo(m), [...(out.get(moveTo(m)) ?? []), m]);
    return out;
  };
  const onMove = (from: number, to: number, promo: number) => {
    const m = game.findMove(from, to, promo);
    if (m === null) return;
    sendOnline({ type: 'move', uci: moveToUci(game.positionCopy(), m), ply: state.moves.length });
  };

  const bar = (side: Color, position: 'top' | 'bottom') => {
    const p = state.players[side];
    return (
      <PlayerBar
        cv={cv} side={side} position={position} name={p?.name ?? 'Waiting for opponent…'} avatar={side === 0 ? '⚪' : '⚫'}
        subtitle={side === you ? 'You' : p ? '' : ''} isTurn={playing && turn === side} thinking={false}
        captured={[]} advantage={0} timed={false} isHuman winner={state.result?.winner === side}
        online={p ? p.connected : undefined}
        clock={state.timeControl ? <OnlineClock state={state} side={side} receivedAt={receivedAt} turn={turn} /> : undefined}
      />
    );
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink(state.code));
      notify('Invite link copied.');
    } catch {
      notify(inviteLink(state.code));
    }
  };

  const resultText = state.result
    ? state.result.winner === null
      ? `Draw ${REASON_TEXT[state.result.reason]}`
      : `${state.result.winner === you ? 'You win' : you === null ? `${state.result.winner === 0 ? 'White' : 'Black'} wins` : 'You lose'} ${REASON_TEXT[state.result.reason]}`
    : null;

  return (
    <div className={`game-screen online ${variantClass(state.variantId)}`}>
      <header className="game-top">
        <button className="icon-btn ghost" onClick={() => { leaveRoom(); go('online'); }} aria-label="Leave the game"><Icon name="back" /></button>
        <div className="game-title">
          <b>{cv.def.name}</b>
          <small>Online · {tc?.category === 'Relaxed' ? 'No clock' : tc?.label} · code {code}{status === 'reconnecting' ? ' · reconnecting…' : ''}</small>
        </div>
        <button className="icon-btn ghost" onClick={() => void copyInvite()} aria-label="Copy invite link"><Icon name="share" /></button>
      </header>

      <main className="game-main">
        <section className="board-col">
          {bar((orientation ^ 1) as Color, 'top')}
          <div className="board-wrap">
            <Board
              cv={cv} board={board} orientation={orientation} seq={game.history.length + (reviewing ? 1000 : 0)}
              animate={last && !reviewing ? [{ from: last.from, to: last.to }] : []}
              lastMove={last ? { from: last.from, to: last.to } : null}
              checkSquare={!reviewing && game.inCheck ? game.kingSquare[turn] : null}
              movableColor={movable} getTargets={targets} onMove={onMove}
              showLegalMoves={settings.showLegalMoves} showCoordinates={settings.showCoordinates}
              animationMs={ANIMATION_MS[settings.animation]} theme={settings.boardTheme}
              onReadOnlyInteract={() => reviewing && setReviewPly(null)}
              onPieceInfo={setPieceInfo}
            />
            {!bothSeated && (
              <div className="pause-overlay">
                <div className="pause-card invite-card">
                  <b>Waiting for your opponent</b>
                  <small>Send this link, or the code <code>{state.code}</code></small>
                  <input readOnly value={inviteLink(state.code)} onFocus={(e) => e.target.select()} aria-label="Invite link" />
                  <button className="btn primary" onClick={() => void copyInvite()}><Icon name="share" /> Copy invite link</button>
                </div>
              </div>
            )}
            {state.drawOffer !== null && you !== null && state.drawOffer !== you && !state.result && (
              <div className="pause-overlay">
                <div className="pause-card">
                  <b>Your opponent offers a draw</b>
                  <div className="row">
                    <button className="btn" onClick={() => sendOnline({ type: 'draw-answer', accept: false })}>Decline</button>
                    <button className="btn primary" onClick={() => sendOnline({ type: 'draw-answer', accept: true })}>Accept</button>
                  </div>
                </div>
              </div>
            )}
          </div>
          {bar(orientation, 'bottom')}
        </section>

        <aside className="side-col">
          {error && <div className="review-banner error-banner">{error}</div>}
          {resultText && (
            <div className="result-box">
              <b>{resultText}</b>
              {you !== null && (
                <button className="btn primary" disabled={state.rematch[you]} onClick={() => sendOnline({ type: 'rematch' })}>
                  {state.rematch[you] ? 'Waiting for opponent…' : state.rematch[(you ^ 1) as Color] ? 'Accept rematch' : 'Rematch'}
                </button>
              )}
            </div>
          )}
          {you === null && <div className="review-banner">You are watching this game.</div>}
          <div className="side-tabs" role="tablist">
            {(['moves', 'chat', 'pieces'] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
                {t === 'moves' ? 'Moves' : t === 'chat' ? `Chat${state.chat.length ? ` (${state.chat.length})` : ''}` : 'Pieces'}
              </button>
            ))}
          </div>
          {tab === 'moves' && <MoveList history={game.history} reviewPly={reviewing ? reviewPly : null} onSelect={(p) => setReviewPly(p)} />}
          {tab === 'pieces' && <PieceGuide cv={cv} />}
          {tab === 'chat' && (
            <div className="chat">
              <div className="chat-lines">
                {state.chat.length === 0 && <p className="muted small">Say hello. Messages are seen by both players.</p>}
                {state.chat.map((l, i) => (
                  <p key={i} className={l.color === you ? 'mine' : ''}><b>{l.name}:</b> {l.text}</p>
                ))}
              </div>
              {you !== null && (
                <form className="chat-form" onSubmit={(e) => { e.preventDefault(); if (chat.trim()) { sendOnline({ type: 'chat', text: chat }); setChat(''); } }}>
                  <input value={chat} maxLength={200} onChange={(e) => setChat(e.target.value)} placeholder="Message" aria-label="Chat message" />
                  <button className="btn" type="submit">Send</button>
                </form>
              )}
            </div>
          )}
          <div className="controls">
            <button className="ctrl" onClick={() => setFlipped((f) => !f)} aria-label="Flip"><Icon name="flip" /><span>Flip</span></button>
            <button className="ctrl" disabled={!playing || you === null || state.drawOffer !== null} onClick={() => sendOnline({ type: 'draw-offer' })} aria-label="Offer draw"><Icon name="handshake" /><span>{state.drawOffer === you && you !== null ? 'Offered' : 'Draw'}</span></button>
            <button className="ctrl danger" disabled={!playing || you === null} onClick={() => setConfirmResign(true)} aria-label="Resign"><Icon name="flag" /><span>Resign</span></button>
            <button className="ctrl" onClick={() => { leaveRoom(); go('online'); }} aria-label="Leave"><Icon name="back" /><span>Leave</span></button>
          </div>
        </aside>
      </main>

      <ConfirmDialog
        open={confirmResign} title="Resign this game?" danger confirmLabel="Resign" body="Your opponent will be awarded the win."
        onConfirm={() => { setConfirmResign(false); sendOnline({ type: 'resign' }); }} onCancel={() => setConfirmResign(false)}
      />
      <PieceInfoModal piece={pieceInfo ? cv.pieces.slice(1).find((p) => p.def.id === pieceInfo)?.def ?? null : null} geometry={cv.def.geometry} onClose={() => setPieceInfo(null)} />
    </div>
  );
}
