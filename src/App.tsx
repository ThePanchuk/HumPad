import { useEffect } from 'react';
import { engine, projectStore, uiStore, useProject, useUi } from './app/singletons';
import { installAutosave, offerRestore } from './app/autosave';
import { DialogHost } from './ui/common/dialog';
import { ExportDialog } from './ui/export/ExportDialog';
import { SnapshotsDialog } from './ui/export/SnapshotsDialog';
import { RecordDialog } from './ui/record/RecordDialog';
import { installKeyboard } from './ui/keyboard';
import { PianoRoll } from './ui/pianoroll/PianoRoll';
import { RollToolbar } from './ui/pianoroll/RollToolbar';
import { PresetBrowser } from './ui/instruments/PresetBrowser';
import { StepSequencer } from './ui/stepseq/StepSequencer';
import { StepToolbar } from './ui/stepseq/StepToolbar';
import { MixerView } from './ui/mixer/MixerView';
import { PadView } from './ui/pads/PadView';
import { TimelineView, TIMELINE_HINT } from './ui/timeline/TimelineView';
import { TopBar } from './ui/TopBar';
import { TrackPanel } from './ui/tracks/TrackPanel';
import { TransportBar } from './ui/transport/TransportBar';

const TEST_MODE = new URLSearchParams(location.search).has('test');

const PAD_HINTS = [
  'Pad oder Taste 1–9, 0: starten/stoppen zum nächsten Takt',
  'Erneut drücken nimmt einen wartenden Wechsel zurück',
  'Bild auf/ab: Bank wechseln',
  'Esc: alle stoppen',
];

const MIXER_HINTS = [
  'Kanalzug anklicken: Effekte dieser Spur bearbeiten',
  'Doppelklick auf Regler: Standardwert',
  'Fades erscheinen in der Zeitleiste unter „Lautstärke“',
];

const DRUM_HINTS = [
  'Klick: Schritt an/aus',
  'In der Zeile ziehen: mehrere setzen bzw. löschen',
  'Senkrecht ziehen: Anschlag',
  'Umschalt+Klick: betont',
  'Name anklicken: anhören',
];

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
  const activeClipId = useUi((s) => s.activeClipId);
  const isDrums = useProject((p) => (activeClipId ? p.clips[activeClipId]?.kind === 'drums' : false));
  const view = useUi((s) => s.view);
  const arrTool = useUi((s) => s.arrTool);
  const showAutomation = useUi((s) => s.showAutomation);

  useEffect(() => installKeyboard(), []);
  // Autosave im Browser; in der Test-Harness (?test) aus, damit Tests nichts hinterlassen.
  useEffect(() => {
    if (TEST_MODE) return;
    const off = installAutosave();
    void offerRestore();
    return off;
  }, []);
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
        {view === 'timeline' ? (
          <TimelineView />
        ) : view === 'mixer' ? (
          <MixerView />
        ) : view === 'pads' ? (
          <PadView />
        ) : isDrums ? (
          <div className="editor">
            <StepToolbar />
            <StepSequencer />
          </div>
        ) : (
          <div className="editor">
            <RollToolbar />
            <PianoRoll />
          </div>
        )}
      </div>
      <RecordDialog />
      <ExportDialog />
      <SnapshotsDialog />
      <DialogHost />
      <footer className="statusbar">
        <span className="status" role="status">
          {status}
        </span>
        <span className="hints">
          {view === 'timeline'
            ? TIMELINE_HINT(arrTool, showAutomation)
            : view === 'mixer'
              ? MIXER_HINTS.join('   ·   ')
              : view === 'pads'
                ? PAD_HINTS.join('   ·   ')
              : (isDrums ? DRUM_HINTS : HINTS).join('   ·   ')}
        </span>
      </footer>
    </div>
  );
}
