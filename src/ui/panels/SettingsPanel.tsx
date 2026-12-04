import { ANIMATION_MS, useSettings, type AnimationSpeed, type BoardTheme } from '../../state/settings';
import { Modal } from '../common/Modal';
import { Segmented } from '../common/Segmented';
import { Toggle } from '../common/Toggle';

const THEMES: { value: BoardTheme; label: string }[] = [
  { value: 'forge', label: 'Forge' },
  { value: 'ocean', label: 'Ocean' },
  { value: 'emerald', label: 'Emerald' },
  { value: 'midnight', label: 'Midnight' },
];

export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettings();
  return (
    <Modal open={open} onClose={onClose} title="Settings" className="settings">
      <section>
        <h3>Board</h3>
        <div className="theme-picker">
          {THEMES.map((t) => (
            <button key={t.value} className={`theme-swatch theme-${t.value} ${s.boardTheme === t.value ? 'active' : ''}`} onClick={() => s.set({ boardTheme: t.value })}>
              <span className="sw"><i /><i /><i /><i /></span>
              {t.label}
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
    </Modal>
  );
}
