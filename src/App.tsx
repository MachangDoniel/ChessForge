import { useEffect } from 'react';
import { usePro } from './monetization/purchases';
import { joinRoom, onlineEnabled, savedRoom } from './net/online';
import { useSession } from './state/session';
import { readSharedFromHash, useCustom } from './state/custom';
import { useSettings } from './state/settings';
import { useUi, type Screen } from './state/ui';
import { ErrorBoundary } from './ui/common/ErrorBoundary';
import { Icon } from './ui/icons';
import { NavRail } from './ui/layout/NavRail';
import { SettingsPanel } from './ui/panels/SettingsPanel';
import { PieceDefs } from './ui/pieces/PieceSvg';
import { CreateScreen } from './ui/screens/CreateScreen';
import { OnlineGameScreen } from './ui/screens/OnlineGameScreen';
import { OnlineLobby } from './ui/screens/OnlineLobby';
import { GameScreen } from './ui/screens/GameScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { Onboarding } from './ui/screens/Onboarding';
import { ProPanel } from './ui/screens/ProPanel';
import { SetupEditor } from './ui/screens/SetupEditor';
import { TrophyRoom } from './ui/screens/TrophyRoom';
import { BoardThemeStyles, DEFAULT_BOARD_THEME, DEFAULT_PIECE_SET, boardThemeOf, pieceSetOf } from './ui/themes';

export function App() {
  const screen = useUi((s) => s.screen);
  const panel = useUi((s) => s.panel);
  const openPanel = useUi((s) => s.openPanel);
  const hasGame = useSession((s) => s.view !== null);
  const { isPro, ready, init } = usePro();
  const { boardTheme, pieceSet, set } = useSettings();

  const notice = useUi((s) => s.notice);
  const { notify, openSetup, go } = useUi();
  const importShared = useCustom((s) => s.importShared);

  useEffect(() => { void init(); }, [init]);

  // A shared game link (#/g/...): add the game to "My games" and open its new-game sheet.
  useEffect(() => {
    const open = () => {
      // Invite link: #/play/ABC234
      const invite = /^#\/play\/([A-Za-z0-9]{6})$/.exec(location.hash);
      if (invite) {
        history.replaceState(null, '', location.pathname);
        if (!onlineEnabled) return notify('Online play is not available on this site yet.');
        joinRoom(invite[1]);
        go('online-game');
        return;
      }
      try {
        const json = readSharedFromHash(location.hash);
        if (json === null) return;
        const id = importShared(json);
        history.replaceState(null, '', location.pathname);
        go('home');
        openSetup(id);
        notify('Shared game added to My games.');
      } catch (e) {
        history.replaceState(null, '', location.pathname);
        notify(`Couldn't open that game: ${(e as Error).message}`);
      }
    };
    open();
    // Back into the online game this tab was playing before a refresh.
    const room = savedRoom();
    if (onlineEnabled && room && !location.hash) {
      joinRoom(room);
      go('online-game');
    }
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, [importShared, go, openSetup, notify]);
  // Pro styles fall back to the free defaults when Pro isn't active (e.g. it ended).
  useEffect(() => {
    if (!ready || isPro) return;
    if (boardThemeOf(boardTheme).pro) set({ boardTheme: DEFAULT_BOARD_THEME });
    if (pieceSetOf(pieceSet).pro) set({ pieceSet: DEFAULT_PIECE_SET });
  }, [ready, isPro, boardTheme, pieceSet, set]);
  return (
    <>
      <PieceDefs />
      <BoardThemeStyles />
      <div className="shell">
        <NavRail />
        <div className="shell-main">
          <ErrorBoundary resetKey={screen} onReset={() => go('home')}>{renderScreen(screen, hasGame)}</ErrorBoundary>
        </div>
      </div>
      <SettingsPanel open={panel === 'settings'} onClose={() => openPanel(null)} />
      <TrophyRoom open={panel === 'trophies'} onClose={() => openPanel(null)} />
      <ProPanel open={panel === 'pro'} onClose={() => openPanel(null)} />
      <Onboarding />
      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button className="icon-btn ghost" onClick={() => notify(null)} aria-label="Dismiss"><Icon name="close" size={16} /></button>
        </div>
      )}
    </>
  );
}

function renderScreen(screen: Screen, hasGame: boolean) {
  if (screen === 'game' && hasGame) return <GameScreen />;
  if (screen === 'create') return <CreateScreen />;
  if (screen === 'setup-editor') return <SetupEditor />;
  if (screen === 'online') return <OnlineLobby />;
  if (screen === 'online-game') return <OnlineGameScreen />;
  return <HomeScreen />;
}
