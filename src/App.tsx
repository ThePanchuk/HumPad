import { useEffect } from 'react';
import { engine, projectStore, uiStore, useProject, useUi } from './app/singletons';
import { installAutosave, offerRestore } from './app/autosave';
import { DialogHost } from './ui/common/dialog';
import { ExportDialog } from './ui/export/ExportDialog';
import { SnapshotsDialog } from './ui/export/SnapshotsDialog';
import { DownloadDialog } from './ui/desktop/DownloadDialog';
import { loadDownloadInfo } from './app/desktopDownload';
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
  'Pad or key 1–9, 0: start/stop at the next bar',
  'Press again to cancel a pending change',
  'Page Up/Down: switch bank',
  'Esc: stop all',
];

const MIXER_HINTS = [
  'Click a channel strip: edit that track’s effects',
  'Double-click a control: default value',
  'Fades appear in the timeline under “Volume”',
];

const DRUM_HINTS = [
  'Click: step on/off',
  'Drag along a row: set or clear several',
  'Drag vertically: velocity',
  'Shift+click: accent',
  'Click a name: listen',
];

const HINTS = [
  'Click: add note · Drag: length',
  'Drag a note: move · right edge: length',
  'Right-click: delete',
  'Ctrl+drag: select box or copy',
  'Alt: no snapping',
  'Ctrl+mouse wheel: zoom · Middle button: pan',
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
  // Download-Angebot der Desktop-App (nur auf der Webseite, wenn download/latest.json existiert).
  useEffect(() => void loadDownloadInfo(), []);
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
      <DownloadDialog />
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
