import { useUi } from './state/ui';
import { useSession } from './state/session';
import { PieceDefs } from './ui/pieces/PieceSvg';
import { GameScreen } from './ui/screens/GameScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { Onboarding } from './ui/screens/Onboarding';

export function App() {
  const screen = useUi((s) => s.screen);
  const hasGame = useSession((s) => s.view !== null);
  return (
    <>
      <PieceDefs />
      <div className="app-bg" aria-hidden="true" />
      {screen === 'game' && hasGame ? <GameScreen /> : <HomeScreen />}
      <Onboarding />
    </>
  );
}
