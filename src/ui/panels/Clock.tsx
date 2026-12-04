import { useEffect, useRef } from 'react';
import { formatClock } from '../../clock/chessClock';
import { play as playSound } from '../../audio/sounds';
import { session } from '../../state/session';

/**
 * Renders a side's remaining time. Reads the monotonic clock every animation frame and writes the
 * DOM directly, so the clock never triggers React re-renders and can't drift.
 */
export function Clock({ side, active, warnSound }: { side: 0 | 1; active: boolean; warnSound: boolean }) {
  const textRef = useRef<HTMLSpanElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const warned = useRef(false);

  useEffect(() => {
    let raf = 0;
    let lastText = '';
    const loop = () => {
      const s = session();
      const clock = s?.clock;
      if (clock && textRef.current && boxRef.current) {
        s.pollFlag();
        const ms = clock.timeLeft(side);
        const text = formatClock(ms);
        if (text !== lastText) {
          textRef.current.textContent = text;
          lastText = text;
        }
        const low = ms < 20_000;
        boxRef.current.classList.toggle('low', low);
        boxRef.current.classList.toggle('critical', ms < 10_000);
        if (warnSound && active && clock.running && ms < 10_000 && !warned.current) {
          warned.current = true;
          playSound('tick');
        }
        if (ms >= 10_000) warned.current = false;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [side, active, warnSound]);

  return (
    <div ref={boxRef} className={`clock ${active ? 'active' : ''}`} role="timer" aria-live="off">
      <span ref={textRef} className="clock-text">--:--</span>
    </div>
  );
}
