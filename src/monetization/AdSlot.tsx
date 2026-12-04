import { useEffect, useRef } from 'react';
import { ADSENSE_CLIENT, ADSENSE_SLOTS, adsMode } from './config';
import { usePro } from './purchases';

declare global {
  interface Window { adsbygoogle?: unknown[] }
}

let scriptAdded = false;
function loadAdSense() {
  if (scriptAdded) return;
  scriptAdded = true;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
  s.crossOrigin = 'anonymous';
  document.head.appendChild(s);
}

/**
 * An ad between screens (home, game over), never on the board during a game.
 * Pro users see nothing. Without a real AdSense client id it shows a labelled demo box.
 * (AdMob only works in Android/iOS apps; on the web the Google equivalent is AdSense.)
 */
export function AdSlot({ placement }: { placement: keyof typeof ADSENSE_SLOTS }) {
  const isPro = usePro((s) => s.isPro);
  const slot = ADSENSE_SLOTS[placement];
  const pushed = useRef(false);
  const live = adsMode === 'live' && slot !== '';

  useEffect(() => {
    if (isPro || !live || pushed.current) return;
    loadAdSense();
    pushed.current = true;
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  }, [isPro, live]);

  if (isPro) return null;
  if (!live) {
    return (
      <div className="ad-slot demo" role="note" aria-label="Advertisement (demo)">
        <span>Ad</span>
        <small>Demo ad space. Real ads appear once an AdSense id is set. Pro removes ads.</small>
      </div>
    );
  }
  return (
    <div className="ad-slot">
      <ins className="adsbygoogle" style={{ display: 'block' }} data-ad-client={ADSENSE_CLIENT} data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
    </div>
  );
}
