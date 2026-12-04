import { usePro } from '../../monetization/purchases';
import { useProfile } from '../../state/profile';
import { useSession } from '../../state/session';
import { useUi, type Panel, type Screen } from '../../state/ui';
import { Icon, type IconName } from '../icons';
import { PieceSvg } from '../pieces/PieceSvg';

interface NavItem {
  id: string;
  label: string;
  icon: IconName;
  screen?: Screen;
  panel?: Panel;
}

const ITEMS: NavItem[] = [
  { id: 'play', label: 'Play', icon: 'home', screen: 'home' },
  { id: 'online', label: 'Online', icon: 'globe', screen: 'online' },
  { id: 'create', label: 'Create', icon: 'wand', screen: 'create' },
  { id: 'trophies', label: 'Trophies', icon: 'trophy', panel: 'trophies' },
  { id: 'settings', label: 'Settings', icon: 'settings', panel: 'settings' },
  { id: 'pro', label: 'Pro', icon: 'crown', panel: 'pro' },
];

/** Left rail on wide screens, bottom tab bar on phones (same buttons). */
export function NavRail() {
  const { screen, panel, go, openPanel } = useUi();
  const inGame = (useSession((s) => s.view !== null) && screen === 'game') || screen === 'online-game';
  const avatar = useProfile((s) => s.profile.avatar);
  const isPro = usePro((s) => s.isPro);
  const active = (it: NavItem) =>
    it.panel ? panel === it.panel : !panel && (it.screen === screen || (it.screen === 'create' && screen === 'setup-editor') || (it.screen === 'online' && screen === 'online-game'));
  return (
    <nav className={`nav-rail${inGame ? ' in-game' : ''}`} aria-label="Main">
      <button className="nav-logo" onClick={() => go('home')} aria-label="ChessForge home">
        <PieceSvg pieceId="amazon" color={0} />
        <span>ChessForge</span>
      </button>
      {ITEMS.map((it) => (
        <button
          key={it.id}
          className={`nav-item${active(it) ? ' active' : ''}${it.id === 'pro' ? ' nav-pro' : ''}`}
          onClick={() => (it.panel ? openPanel(it.panel) : (openPanel(null), go(it.screen!)))}
          aria-current={active(it) ? 'page' : undefined}
        >
          <Icon name={it.icon} />
          <span>{it.id === 'pro' && isPro ? 'Pro ✓' : it.label}</span>
        </button>
      ))}
      <span className="nav-spacer" />
      <button className="nav-item nav-profile" onClick={() => openPanel('trophies')} aria-label="Profile">
        <span className="avatar sm">{avatar}</span>
      </button>
    </nav>
  );
}
