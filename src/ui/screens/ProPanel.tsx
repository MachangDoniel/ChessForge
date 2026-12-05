import { useEffect, useState } from 'react';
import { usePro } from '../../monetization/purchases';
import { Modal } from '../common/Modal';
import { PieceSvg } from '../pieces/PieceSvg';

const PERKS: { icon: string; title: string; body: string }[] = [
  { icon: '🎨', title: 'Every board and piece style', body: 'Walnut, Marble, Coral and Midnight boards, plus Flat and Gold & Ebony pieces.' },
  { icon: '🧩', title: 'Create your own pieces', body: 'Build a piece from simple moves (slide, jump, step), give it a look, and play with it.' },
  { icon: '♟', title: 'Your own setups and rules', body: 'Place any army on the board, pick promotions, switch castling or en passant on and off.' },
  { icon: '🔗', title: 'Share and play online', body: 'Send your custom game as a link, or play it online with a friend.' },
  { icon: '🚫', title: 'No ads', body: 'Ads disappear everywhere.' },
];

export function ProPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { mode, available, ready, isPro, plans, busy, error, init, purchase, restore, resetDemo } = usePro();
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => { if (open) void init(); }, [open, init]);
  const selected = chosen ?? plans.find((p) => p.best)?.id ?? plans[0]?.id ?? null;

  return (
    <Modal open={open} onClose={onClose} className="pro-panel" title={<span className="pro-title"><PieceSvg pieceId="amazon" color={0} set="regal" /> ChessForge Pro</span>}>
      {isPro ? (
        <div className="pro-active">
          <b>Pro is active. Thank you!</b>
          <p className="muted">Everything below is unlocked.</p>
        </div>
      ) : (
        <p className="pro-sub">Make ChessForge yours: custom pieces, setups and styles.</p>
      )}

      <ul className="pro-perks">
        {PERKS.map((p) => (
          <li key={p.title}><span className="pp-icon">{p.icon}</span><span><b>{p.title}</b><small>{p.body}</small></span></li>
        ))}
      </ul>

      {!isPro && available && (
        <>
          {!ready && <p className="muted">Loading plans…</p>}
          <div className="pro-plans" role="radiogroup" aria-label="Plans">
            {plans.map((p) => (
              <button key={p.id} role="radio" aria-checked={selected === p.id} className={`pro-plan${selected === p.id ? ' active' : ''}`} onClick={() => setChosen(p.id)}>
                {p.best && <span className="pro-best">Best value</span>}
                <b>{p.title}</b>
                <span className="pro-price">{p.price}</span>
                <small>{p.period}</small>
              </button>
            ))}
          </div>
          <button className="btn primary huge" disabled={!selected || busy} onClick={() => selected && void purchase(selected)}>
            {busy ? 'Working…' : mode === 'demo' ? 'Unlock Pro (demo)' : 'Continue'}
          </button>
        </>
      )}

      {error && <p className="pro-error" role="alert">{error}</p>}
      {!available ? (
        <p className="pro-note"><b>Pro is coming soon.</b> Everything else in ChessForge stays free.</p>
      ) : mode === 'demo' ? (
        <p className="pro-note">
          <b>Demo mode:</b> no payment is taken and Pro unlocks in this browser only.
          {isPro && <> <button className="link" onClick={resetDemo}>Back to free</button></>}
        </p>
      ) : (
        <p className="pro-note">Payments are handled by RevenueCat. <button className="link" onClick={() => void restore()}>Restore purchases</button></p>
      )}
    </Modal>
  );
}
