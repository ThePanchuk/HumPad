import { useEffect } from 'react';
import { engine, projectStore, uiStore, useUi } from './app/singletons';
import { DialogHost } from './ui/common/dialog';
import { installKeyboard } from './ui/keyboard';
import { PianoRoll } from './ui/pianoroll/PianoRoll';
import { RollToolbar } from './ui/pianoroll/RollToolbar';
import { PresetBrowser } from './ui/instruments/PresetBrowser';
import { TopBar } from './ui/TopBar';
import { TrackPanel } from './ui/tracks/TrackPanel';
import { TransportBar } from './ui/transport/TransportBar';

const HINTS = [
  'Klick: Note setzen · Ziehen: Länge',
  'Note ziehen: verschieben · rechter Rand: Länge',
  'Rechtsklick: löschen',
  'Strg+Ziehen: Rahmen bzw. Kopie',
  'Alt: ohne Raster',
  'Strg+Mausrad: Zoom · Mittlere Taste: verschieben',
];

export function App() {
  const status = useUi((s) => s.status);
  const sidebarOpen = useUi((s) => s.sidebarOpen);

  useEffect(() => installKeyboard(), []);
  // iOS gibt Audio erst nach touchend/click frei – beim ersten Tippen die Engine starten.
  useEffect(() => {
    const unlock = () => void engine.ensureStarted();
    window.addEventListener('touchend', unlock, { once: true });
    window.addEventListener('click', unlock, { once: true });
    return () => {
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('click', unlock);
    };
  }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      const s = projectStore.getState();
      if (s.project !== s.savedProject) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  return (
    <div className={`app ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <TopBar />
      <TransportBar />
      <div className="main">
        <div className="backdrop" onClick={() => uiStore.getState().set({ sidebarOpen: false })} />
        <aside className="sidebar">
          <TrackPanel />
          <PresetBrowser />
        </aside>
        <div className="editor">
          <RollToolbar />
          <PianoRoll />
        </div>
      </div>
      <DialogHost />
      <footer className="statusbar">
        <span className="status" role="status">
          {status}
        </span>
        <span className="hints">{HINTS.join('   ·   ')}</span>
      </footer>
    </div>
  );
}
