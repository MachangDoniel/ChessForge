import { useState } from 'react';
import { play as playSound } from '../../audio/sounds';
import { AVATARS, useProfile } from '../../state/profile';
import { Modal } from '../common/Modal';
import { PieceSvg } from '../pieces/PieceSvg';

export function Onboarding() {
  const { profile, setProfile } = useProfile();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile.name === 'Challenger' ? '' : profile.name);
  const [avatar, setAvatar] = useState(profile.avatar);
  if (profile.onboarded) return null;
  const next = () => {
    playSound('click');
    setStep((s) => s + 1);
  };
  const finish = () => {
    playSound('levelup');
    setProfile({ name: name.trim() || 'Challenger', avatar, onboarded: true });
  };
  return (
    <Modal open sticky className="onboarding">
      <div className="ob-dots">{[0, 1, 2].map((i) => <span key={i} className={i === step ? 'on' : ''} />)}</div>
      {step === 0 && (
        <div className="ob-step">
          <div className="ob-pieces">
            {['archbishop', 'amazon', 'chancellor'].map((p, i) => (
              <span key={p} style={{ animationDelay: `${i * 120}ms` }}><PieceSvg pieceId={p} color={i === 1 ? 0 : 1} /></span>
            ))}
          </div>
          <h2>Welcome to ChessForge</h2>
          <p>Classic chess, reforged. Battle with powerful hybrid pieces like the <b>Amazon</b>, <b>Archbishop</b> and <b>Chancellor</b>.</p>
          <button className="btn primary big block" onClick={next}>Let's go</button>
        </div>
      )}
      {step === 1 && (
        <div className="ob-step">
          <h2>Who's playing?</h2>
          <input className="name-input big" placeholder="Your name" value={name} maxLength={18} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && next()} />
          <div className="avatar-grid">
            {AVATARS.map((a) => (
              <button key={a} className={`avatar-opt ${a === avatar ? 'active' : ''}`} onClick={() => { setAvatar(a); playSound('select'); }}>{a}</button>
            ))}
          </div>
          <button className="btn primary big block" onClick={next}>Continue</button>
        </div>
      )}
      {step === 2 && (
        <div className="ob-step">
          <h2>Level up as you play</h2>
          <ul className="ob-list">
            <li><span>⚡</span><div><b>Earn XP</b><small>Every game counts. Beat tougher bots for more.</small></div></li>
            <li><span>★</span><div><b>Master each mode</b><small>Win against level 2, 4 and 6 bots to collect 3 stars.</small></div></li>
            <li><span>🏅</span><div><b>Unlock achievements</b><small>Comebacks, quick mates, win streaks and more.</small></div></li>
          </ul>
          <button className="btn primary big block" onClick={finish}>Start playing</button>
        </div>
      )}
    </Modal>
  );
}
