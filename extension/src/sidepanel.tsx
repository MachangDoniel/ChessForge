import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { analyzePosition } from './coach';
import type { ExtensionMessage, StrategyAnalysis } from './types';
import './sidepanel.css';

function App(): React.ReactElement {
  const [fen, setFen] = useState<string | null>(null);
  const [isLiveGame, setIsLiveGame] = useState(false);
  const [showArrows, setShowArrows] = useState(true);
  const [analysis, setAnalysis] = useState<StrategyAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sendOverlay = (data: StrategyAnalysis | null, arrows: boolean): void => {
    const msg: ExtensionMessage = {
      type: 'OVERLAY_UPDATE',
      bestFrom: data?.bestMove.from ?? null,
      bestTo: data?.bestMove.to ?? null,
      threatFrom: data?.threat?.from || null,
      threatTo: data?.threat?.to || null,
      hangingSquares: data?.hangingOurs.map((h) => h.square) ?? [],
      showArrows: arrows && Boolean(data),
    };
    void chrome.runtime.sendMessage(msg).catch(() => {});
  };

  useEffect(() => {
    const onMessage = (raw: unknown): void => {
      const msg = raw as ExtensionMessage;
      if (msg.type !== 'BOARD_STATE') return;

      setFen(msg.fen);
      setIsLiveGame(msg.isLiveHumanGame);

      if (msg.isLiveHumanGame) {
        setAnalysis(null);
        setError(null);
        sendOverlay(null, false);
        return;
      }

      try {
        const res = analyzePosition(msg.fen, 4, 350);
        setAnalysis(res);
        setError(null);
        sendOverlay(res, showArrows);
      } catch (e) {
        setAnalysis(null);
        setError(e instanceof Error ? e.message : 'Unable to analyze position');
        sendOverlay(null, false);
      }
    };

    chrome.runtime.onMessage.addListener(onMessage);
    void chrome.runtime.sendMessage({ type: 'REQUEST_BOARD_STATE' } satisfies ExtensionMessage).catch(() => {});

    return () => {
      // Manifest V3 listener cleanup is handled on panel close.
    };
  }, [showArrows]);

  const handleToggleArrows = (checked: boolean): void => {
    setShowArrows(checked);
    sendOverlay(analysis, checked);
  };

  const handleRefresh = (): void => {
    void chrome.runtime.sendMessage({ type: 'REQUEST_BOARD_STATE' } satisfies ExtensionMessage).catch(() => {});
  };

  return (
    <div className="panel">
      <div className="header">
        <span className="title">ChessForge Study Coach</span>
        {analysis && <span className="eval-badge">{analysis.evalLabel}</span>}
      </div>

      <div className="controls">
        <label className="toggle">
          <input
            type="checkbox"
            checked={showArrows}
            onChange={(e) => handleToggleArrows(e.target.checked)}
          />
          Board arrows
        </label>
        <button className="btn" type="button" onClick={handleRefresh}>
          Sync Board
        </button>
      </div>

      {isLiveGame && (
        <div className="card card-warn">
          <div className="card-label">Fair-Play Pause</div>
          <div>
            Live game detected. Move suggestions and threat arrows are paused during live play to
            keep your Chess.com account safe. Open <strong>Game Review</strong> or{' '}
            <strong>Analysis</strong> after the game to study with ChessForge.
          </div>
        </div>
      )}

      {!isLiveGame && !fen && (
        <div className="card">
          <div className="card-label">Waiting for Chess.com</div>
          <div className="muted">
            Open a Chess.com <strong>Play Computer</strong>, <strong>Analysis</strong>,{' '}
            <strong>Puzzles</strong>, or finished <strong>Game</strong> page, then click{' '}
            <em>Sync Board</em>.
          </div>
        </div>
      )}

      {error && (
        <div className="card card-warn">
          <div className="card-label">Position Note</div>
          <div>{error}</div>
        </div>
      )}

      {analysis && (
        <>
          <div className="card card-best">
            <div className="card-label">
              Suggested Next Move ({analysis.sideToMove === 'w' ? 'White' : 'Black'} to move)
            </div>
            <div className="big-move">
              {analysis.bestMove.san}{' '}
              <span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>
                ({analysis.bestMove.from} → {analysis.bestMove.to})
              </span>
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
              Depth {analysis.depth} · {analysis.nodes.toLocaleString()} nodes
            </div>
          </div>

          {analysis.threat && (
            <div className="card card-threat">
              <div className="card-label">What Might Hurt You</div>
              <div className="threat-move">{analysis.threat.san}</div>
              <div style={{ marginTop: 4 }}>{analysis.threat.summary}</div>
            </div>
          )}

          <div className="card">
            <div className="card-label">Good Moves</div>
            {analysis.goodMoves.map((m) => (
              <div className="move-row" key={m.uci}>
                <span>
                  <strong>{m.san}</strong> <span className="muted">({m.from}→{m.to})</span>
                </span>
                <span className={`grade grade-${m.grade}`}>
                  {m.grade} {m.cpLoss > 0 ? `(-${m.cpLoss} cp)` : ''}
                </span>
              </div>
            ))}
          </div>

          {analysis.badMoves.length > 0 && (
            <div className="card">
              <div className="card-label">Moves to Avoid</div>
              {analysis.badMoves.map((m) => (
                <div className="move-row" key={m.uci}>
                  <span>
                    <strong>{m.san}</strong> <span className="muted">({m.from}→{m.to})</span>
                  </span>
                  <span className={`grade grade-${m.grade}`}>
                    {m.grade} (-{m.cpLoss} cp)
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="card">
            <div className="card-label">Early Strategy Tips</div>
            <ul className="tips">
              {analysis.tips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(<App />);
}
