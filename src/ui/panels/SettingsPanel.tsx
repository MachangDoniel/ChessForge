import { useState } from 'react';
import { checkAdminPassword } from '../../admin/admin';
import { usePro } from '../../monetization/purchases';
import { useUi } from '../../state/ui';
import { Icon } from '../icons';
import { ANIMATION_MS, useSettings, type AnimationSpeed } from '../../state/settings';
import { Modal } from '../common/Modal';
import { Segmented } from '../common/Segmented';
import { Toggle } from '../common/Toggle';
import { PieceSvg } from '../pieces/PieceSvg';
import { BOARD_THEMES, PIECE_SETS } from '../themes';

export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettings();
  const isPro = usePro((p) => p.isPro);
  const openPanel = useUi((u) => u.openPanel);
  /** Pro items open the Pro screen for free users instead of applying. */
  const pick = (pro: boolean, apply: () => void) => (pro && !isPro ? openPanel('pro') : apply());
  const lock = (pro: boolean) => pro && !isPro && <span className="lock" aria-label="Pro"><Icon name="lock" size={12} /></span>;
  return (
    <Modal open={open} onClose={onClose} title="Settings" className="settings">
      <section>
        <h3>Board</h3>
        <div className="theme-picker">
          {BOARD_THEMES.map((t) => (
            <button key={t.id} className={`theme-swatch theme-${t.id} ${s.boardTheme === t.id ? 'active' : ''}`} onClick={() => pick(t.pro, () => s.set({ boardTheme: t.id }))}>
              <span className="sw"><i /><i /><i /><i /></span>{lock(t.pro)}
              {t.label}
            </button>
          ))}
        </div>
        <h3>Pieces</h3>
        <div className="theme-picker">
          {PIECE_SETS.map((p) => (
            <button key={p.id} className={`theme-swatch piece-swatch ${s.pieceSet === p.id ? 'active' : ''}`} onClick={() => pick(p.pro, () => s.set({ pieceSet: p.id }))}>{lock(p.pro)}
              <span className="ps"><PieceSvg pieceId="knight" color={0} set={p.id} /><PieceSvg pieceId="knight" color={1} set={p.id} /></span>
              {p.label}
            </button>
          ))}
        </div>
        <Toggle label="Show legal moves" checked={s.showLegalMoves} onChange={(v) => s.set({ showLegalMoves: v })} />
        <Toggle label="Show coordinates" checked={s.showCoordinates} onChange={(v) => s.set({ showCoordinates: v })} />
        <Toggle label="Auto-flip board in Pass & Play" checked={s.autoFlipLocal} onChange={(v) => s.set({ autoFlipLocal: v })} />
      </section>
      <section>
        <h3>Animation</h3>
        <Segmented<AnimationSpeed>
          value={s.animation}
          onChange={(v) => s.set({ animation: v })}
          options={(Object.keys(ANIMATION_MS) as AnimationSpeed[]).map((k) => ({ value: k, label: k[0].toUpperCase() + k.slice(1) }))}
        />
      </section>
      <section>
        <h3>Sound & feel</h3>
        <Toggle label="Sound effects" checked={s.sound} onChange={(v) => s.set({ sound: v })} />
        <label className="slider-row">
          <span>Volume</span>
          <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => s.set({ volume: Number(e.target.value) })} disabled={!s.sound} />
        </label>
        <Toggle label="Vibration (mobile)" checked={s.haptics} onChange={(v) => s.set({ haptics: v })} />
      </section>
      <AdminSection />
    </Modal>
  );
}

function AdminSection() {
  const s = useSettings();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);

  const unlock = async () => {
    setChecking(true);
    const ok = await checkAdminPassword(password);
    setChecking(false);
    setPassword('');
    setError(!ok);
    if (ok) s.set({ adminUnlocked: true, moveHints: true });
  };

  return (
    <section className="admin-section">
      <h3>Admin</h3>
      {s.adminUnlocked ? (
        <>
          <Toggle label="Suggest best move (vs bot & Pass & Play)" checked={s.moveHints} onChange={(v) => s.set({ moveHints: v })} />
          <LimitSliders depth={s.hintDepth} timeMs={s.hintTimeMs} disabled={!s.moveHints} onChange={(d, t) => s.set({ hintDepth: d, hintTimeMs: t })} />
          <Toggle label="Override bot depth & time" checked={s.botOverride} onChange={(v) => s.set({ botOverride: v })} />
          <LimitSliders depth={s.botDepth} timeMs={s.botTimeMs} disabled={!s.botOverride} onChange={(d, t) => s.set({ botDepth: d, botTimeMs: t })} />
          <small className="admin-note">The search stops at whichever limit it reaches first. The bot keeps its level's style (randomness, blunders); only depth and time change.</small>
          <button className="btn" onClick={() => s.set({ adminUnlocked: false })}>Lock admin</button>
        </>
      ) : (
        <form className="admin-unlock" onSubmit={(e) => { e.preventDefault(); void unlock(); }}>
          <input
            type="password" placeholder="Admin password" autoComplete="off" value={password}
            onChange={(e) => { setPassword(e.target.value); setError(false); }} aria-label="Admin password"
          />
          <button className="btn primary" type="submit" disabled={!password || checking}>Get admin access</button>
          {error && <small className="admin-error">Wrong password</small>}
        </form>
      )}
    </section>
  );
}

function LimitSliders({ depth, timeMs, disabled, onChange }: { depth: number; timeMs: number; disabled: boolean; onChange: (depth: number, timeMs: number) => void }) {
  return (
    <div className="limit-sliders">
      <label className="slider-row">
        <span>Max depth <b>{depth}</b></span>
        <input type="range" min={1} max={30} step={1} value={depth} disabled={disabled} onChange={(e) => onChange(Number(e.target.value), timeMs)} />
      </label>
      <label className="slider-row">
        <span>Think time <b>{(timeMs / 1000).toFixed(1)}s</b></span>
        <input type="range" min={200} max={10000} step={100} value={timeMs} disabled={disabled} onChange={(e) => onChange(depth, Number(e.target.value))} />
      </label>
    </div>
  );
}
