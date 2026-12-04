import { useState } from 'react';
import { TIME_CONTROL_PRESETS } from '../../clock/chessClock';
import { usePro } from '../../monetization/purchases';
import { createOnlineRoom, joinRoom, onlineEnabled, quickMatch, useOnline } from '../../net/online';
import { useCustom } from '../../state/custom';
import { useUi } from '../../state/ui';
import { VARIANTS, getVariant } from '../../variants';
import { Segmented } from '../common/Segmented';
import { Icon } from '../icons';

/** Play online: invite a friend, quick match, or join with a code. */
export function OnlineLobby() {
  const myGames = useCustom((s) => s.variants);
  const isPro = usePro((s) => s.isPro);
  const { go, openPanel } = useUi();
  const lobbyError = useOnline((s) => s.error);
  const [mode, setMode] = useState(VARIANTS[0].id);
  const [tc, setTc] = useState('10+0');
  const [color, setColor] = useState<'white' | 'random' | 'black'>('random');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<null | 'friend' | 'quick'>(null);
  const [error, setError] = useState<string | null>(null);
  const isCustom = mode.startsWith('custom-');

  if (!onlineEnabled) {
    return (
      <div className="create">
        <header className="create-head"><h1><Icon name="globe" /> Play online</h1></header>
        <p className="muted">Online play needs the ChessForge server, and it isn&apos;t connected on this site yet. You can still play the computer or a friend on this device.</p>
      </div>
    );
  }

  const run = async (kind: 'friend' | 'quick') => {
    if (kind === 'friend' && isCustom && !isPro) return openPanel('pro');
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'friend') {
        await createOnlineRoom(isCustom ? { customVariant: getVariant(mode), timeControlId: tc, color } : { variantId: mode, timeControlId: tc, color });
      } else {
        await quickMatch({ variantId: isCustom ? VARIANTS[0].id : mode, timeControlId: tc });
      }
      go('online-game');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="create online-lobby">
      <header className="create-head">
        <h1><Icon name="globe" /> Play online</h1>
        <p className="muted">Play a friend with a link, or get matched with someone waiting.</p>
      </header>

      <section className="lobby-card">
        <label className="field">
          <span>Mode</span>
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            {VARIANTS.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            {myGames.length > 0 && (
              <optgroup label="My games (Pro, friend games only)">
                {myGames.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </optgroup>
            )}
          </select>
        </label>
        <label className="field">
          <span>Time</span>
          <select value={tc} onChange={(e) => setTc(e.target.value)}>
            {TIME_CONTROL_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.category} · {p.label}</option>)}
          </select>
        </label>
        <div className="field">
          <span>Your colour (friend games)</span>
          <Segmented value={color} onChange={setColor} options={[{ value: 'white', label: 'White' }, { value: 'random', label: 'Random' }, { value: 'black', label: 'Black' }]} />
        </div>
        <div className="lobby-actions">
          <button className="btn primary big" disabled={busy !== null} onClick={() => void run('friend')}>
            <Icon name="users" /> {busy === 'friend' ? 'Creating…' : 'Play a friend'}
          </button>
          <button className="btn big" disabled={busy !== null || isCustom} onClick={() => void run('quick')} title={isCustom ? 'Quick match is for the standard modes' : undefined}>
            <Icon name="bolt" /> {busy === 'quick' ? 'Finding…' : 'Quick match'}
          </button>
        </div>
      </section>

      <section className="lobby-card">
        <form className="join-row" onSubmit={(e) => { e.preventDefault(); joinRoom(code); if (/^[A-Za-z0-9]{6}$/.test(code.trim())) go('online-game'); }}>
          <label className="field">
            <span>Have a code?</span>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="ABC234" aria-label="Game code" />
          </label>
          <button className="btn" type="submit">Join</button>
        </form>
      </section>

      {(error ?? lobbyError) && <p className="form-error" role="alert">{error ?? lobbyError}</p>}
    </div>
  );
}
