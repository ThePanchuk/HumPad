import { useEffect } from 'react';
import { projectStore, useUi } from './app/singletons';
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

  useEffect(() => installKeyboard(), []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      const s = projectStore.getState();
      if (s.project !== s.savedProject) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  return (
    <div className="app">
      <TopBar />
      <TransportBar />
      <div className="main">
        <aside className="sidebar">
          <TrackPanel />
          <PresetBrowser />
        </aside>
        <div className="editor">
          <RollToolbar />
          <PianoRoll />
        </div>
      </div>
      <footer className="statusbar">
        <span className="status" role="status">
          {status}
        </span>
        <span className="hints">{HINTS.join('   ·   ')}</span>
      </footer>
    </div>
  );
}
