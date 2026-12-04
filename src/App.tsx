import { useSession } from './state/session';
import { useUi } from './state/ui';
import { NavRail } from './ui/layout/NavRail';
import { SettingsPanel } from './ui/panels/SettingsPanel';
import { PieceDefs } from './ui/pieces/PieceSvg';
import { GameScreen } from './ui/screens/GameScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { Onboarding } from './ui/screens/Onboarding';
import { TrophyRoom } from './ui/screens/TrophyRoom';
import { BoardThemeStyles } from './ui/themes';

export function App() {
  const screen = useUi((s) => s.screen);
  const panel = useUi((s) => s.panel);
  const openPanel = useUi((s) => s.openPanel);
  const hasGame = useSession((s) => s.view !== null);
  return (
    <>
      <PieceDefs />
      <BoardThemeStyles />
      <div className="shell">
        <NavRail />
        <div className="shell-main">{screen === 'game' && hasGame ? <GameScreen /> : <HomeScreen />}</div>
      </div>
      <SettingsPanel open={panel === 'settings'} onClose={() => openPanel(null)} />
      <TrophyRoom open={panel === 'trophies'} onClose={() => openPanel(null)} />
      <Onboarding />
    </>
  );
}
