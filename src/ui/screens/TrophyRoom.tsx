import { useState } from 'react';
import { ACHIEVEMENTS, RANKS, levelProgress, masteryStars } from '../../progression/progression';
import { AVATARS, useProfile } from '../../state/profile';
import { VARIANTS } from '../../variants';
import { Modal } from '../common/Modal';

export function TrophyRoom({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, progress, setProfile } = useProfile();
  const [editing, setEditing] = useState(false);
  const lvl = levelProgress(progress.xp);
  const nextRank = RANKS.find((r) => r.minLevel > lvl.level);
  return (
    <Modal open={open} onClose={onClose} title="Trophy Room" className="trophies">
      <div className="tr-profile">
        <button className="avatar xl" onClick={() => setEditing((e) => !e)} aria-label="Change avatar">{profile.avatar}</button>
        <div className="tr-id">
          <input className="name-input" value={profile.name} maxLength={18} onChange={(e) => setProfile({ name: e.target.value })} aria-label="Your name" />
          <div className="tr-rank">{lvl.rank.icon} {lvl.rank.title} · Level {lvl.level}</div>
          <div className="level-row">
            <div className="xp-bar"><div className="xp-fill" style={{ width: `${lvl.fraction * 100}%` }} /></div>
            <small>{lvl.into} / {lvl.needed} XP</small>
          </div>
          {nextRank && <small className="muted">Next rank: {nextRank.icon} {nextRank.title} at level {nextRank.minLevel}</small>}
        </div>
      </div>
      {editing && (
        <div className="avatar-grid">
          {AVATARS.map((a) => (
            <button key={a} className={`avatar-opt ${a === profile.avatar ? 'active' : ''}`} onClick={() => { setProfile({ avatar: a }); setEditing(false); }}>{a}</button>
          ))}
        </div>
      )}

      <h3>Mode mastery</h3>
      <div className="mastery-grid">
        {VARIANTS.map((v) => {
          const s = progress.stats[v.id] ?? { wins: 0, draws: 0, losses: 0 };
          const stars = masteryStars(progress.bestWinLevel[v.id]);
          return (
            <div key={v.id} className={`mastery v-${v.id}`}>
              <b>{v.name.replace(' Chess', '')}</b>
              <span className="stars">{[0, 1, 2].map((i) => <span key={i} className={`star ${i < stars ? 'on' : ''}`}>★</span>)}</span>
              <small>{s.wins}W · {s.draws}D · {s.losses}L</small>
            </div>
          );
        })}
      </div>
      <p className="muted small">Earn stars by beating level 2, 4 and 6 bots in each mode.</p>

      <h3>Achievements <span className="muted">{Object.keys(progress.achievements).length}/{ACHIEVEMENTS.length}</span></h3>
      <div className="ach-grid">
        {ACHIEVEMENTS.map((a) => {
          const got = progress.achievements[a.id];
          return (
            <div key={a.id} className={`ach-card tier-${a.tier} ${got ? 'got' : 'locked'}`}>
              <span className="ach-icon">{got ? a.icon : '🔒'}</span>
              <div>
                <b>{a.title}</b>
                <small>{a.description}</small>
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
