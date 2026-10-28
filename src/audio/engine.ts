import * as Tone from 'tone';
import { PPQ, ticksPerBar, ticksToSeconds } from '../model/time';
import type { ClipId, PadMode, Project, Tick, Track, TrackId } from '../model/types';
import {
  applyBoundary,
  createPadRuntime,
  nextBoundary,
  requestStopAll,
  requestToggle,
  type ActivePad,
  type PadRuntime,
  type PerfEvent,
} from '../loopstation/padLogic';
import type { ProjectStore } from '../state/projectStore';
import {
  clipPosition,
  collectEvents,
  playbackEnd,
  songPosition,
  type PadsPlayState,
  type PlayState,
  type ScheduledEvent,
} from './events';
import { automationGain } from '../model/ops/mixer';
import { createEffect, type EffectNode } from './effects/builders';
import { getPreset, type Voice } from './instruments/registry';
import { catchUp, Scheduler } from './scheduler';

// Audio-Engine: liest das Projekt (nur lesend) und gleicht den Tone.js-Graphen ab.
// Signalweg pro Spur: Instrument → Einschub → Effekte … → Fade (Automation) →
// Channel (Lautstärke/Pan/Mute/Solo) → Master → Limiter → Ausgang.

interface TrackChannel {
  presetId: string;
  voice: Voice;
  /** Eigene Stimme fürs Vorhören (erst bei Bedarf), damit Vorschau-Töne die geplanten Noten der Wiedergabe nicht stören. */
  previewVoice: Voice | null;
  insert: Tone.Gain;
  effects: { id: string; type: string; node: EffectNode }[];
  /** Aufbau der Kette (Typen, Reihenfolge, an/aus) – bei Änderung wird neu verkabelt. */
  chainSig: string;
  fade: Tone.Gain;
  channel: Tone.Channel;
  meter: Tone.Meter;
}

export interface PadSnapshot {
  active: ActivePad[];
  pending: { clipId: string; action: 'start' | 'stop' }[];
}

export interface Levels {
  tracks: Record<TrackId, number>; // dBFS
  master: number;
}

export interface EngineOptions {
  metronome(): boolean;
  /** Vorhören erlaubt? Aus: preview()/previewPreset() bleiben stumm, nur die Wiedergabe klingt. */
  previews(): boolean;
}

export class AudioEngine {
  private channels = new Map<TrackId, TrackChannel>();
  private master: Tone.Gain | null = null;
  private limiter: Tone.Limiter | null = null;
  private masterMeter: Tone.Meter | null = null;
  private click: Tone.Synth | null = null;
  private scheduler: Scheduler;
  private unsubscribe: (() => void) | null = null;
  private playState: PlayState | null = null;
  private listeners = new Set<() => void>();
  private startPromise: Promise<void> | null = null;
  private presetPreviews = new Map<string, { voice: Voice; timer: number }>();
  private auditioning: { voice: Voice | null; source: AudioBufferSourceNode | null; onEnd?: () => void; timer: number } | null =
    null;
  /** Loopstation: Laufzeitzustand der Pads (überlebt Stopps nicht). */
  private padRuntime: PadRuntime = createPadRuntime();
  /** Hörbarer Zustand der Pads für die Oberfläche (wird zur Klangzeit aktualisiert). */
  private padView: PadSnapshot = { active: [], pending: [] };
  private perfLog: { from: Tick; activeAtStart: ActivePad[]; events: PerfEvent[] } | null = null;
  private perfPendingStart = false;

  constructor(
    private store: ProjectStore,
    private opts: EngineOptions,
  ) {
    this.scheduler = new Scheduler(
      {
        bpm: () => this.project.bpm,
        events: (from, to) =>
          this.playState ? collectEvents(this.project, this.playState, from, to, this.opts.metronome()) : [],
        end: () => (this.playState ? playbackEnd(this.project, this.playState) : null),
        window: (from, to, time, endTime) => this.automate(from, to, time, endTime),
      },
      (ev, time) => this.trigger(ev, time),
      (time) => Tone.getDraw().schedule(() => this.stop(), time),
    );
  }

  private get project(): Project {
    return this.store.getState().project;
  }

  get ready(): boolean {
    return this.master !== null;
  }

  /** Muss aus einer Nutzeraktion heraus aufgerufen werden (Autoplay-Regel). */
  ensureStarted(): Promise<void> {
    if (!this.startPromise) {
      this.startPromise = (async () => {
        await Tone.start();
        const transport = Tone.getTransport();
        transport.PPQ = PPQ;
        this.limiter = new Tone.Limiter(-1).toDestination();
        this.masterMeter = new Tone.Meter({ smoothing: 0.8 });
        this.limiter.connect(this.masterMeter);
        this.master = new Tone.Gain(1).connect(this.limiter);
        this.click = new Tone.Synth({
          oscillator: { type: 'square' },
          envelope: { attack: 0.001, decay: 0.035, sustain: 0, release: 0.02 },
          volume: -14,
        }).connect(this.master);
        this.sync(this.project);
        const unsubStore = this.store.subscribe((s, prev) => {
          if (s.project !== prev.project) this.sync(s.project);
        });
        // Echtzeit-Kontext festhalten (der Export tauscht vorübergehend den globalen Kontext)
        const ctx = Tone.getContext();
        const adaptLookAhead = () => {
          ctx.lookAhead = document.visibilityState === 'hidden' ? LOOKAHEAD_HIDDEN : LOOKAHEAD_VISIBLE;
        };
        document.addEventListener('visibilitychange', adaptLookAhead);
        adaptLookAhead();
        this.unsubscribe = () => {
          unsubStore();
          document.removeEventListener('visibilitychange', adaptLookAhead);
        };
      })();
    }
    return this.startPromise;
  }

  private sync(project: Project): void {
    if (!this.master) return;
    Tone.getTransport().bpm.value = project.bpm;
    this.master.gain.value = Tone.dbToGain(project.master.volumeDb);
    const seen = new Set<TrackId>();
    for (const track of project.tracks) {
      seen.add(track.id);
      this.syncTrack(track);
    }
    for (const [id, ch] of this.channels) {
      if (!seen.has(id)) {
        disposeChannel(ch);
        this.channels.delete(id);
      }
    }
  }

  private syncTrack(track: Track): void {
    let ch = this.channels.get(track.id);
    if (!ch) {
      const channel = new Tone.Channel().connect(this.master!);
      const meter = new Tone.Meter({ smoothing: 0.8 });
      channel.connect(meter);
      const fade = new Tone.Gain(1).connect(channel);
      const insert = new Tone.Gain(1).connect(fade);
      const voice = getPreset(track.instrument.presetId).create();
      voice.output.connect(insert);
      ch = { presetId: track.instrument.presetId, voice, previewVoice: null, insert, effects: [], chainSig: '', fade, channel, meter };
      this.channels.set(track.id, ch);
    } else if (ch.presetId !== track.instrument.presetId) {
      ch.voice.dispose();
      ch.voice = getPreset(track.instrument.presetId).create();
      ch.voice.output.connect(ch.insert);
      ch.previewVoice?.dispose();
      ch.previewVoice = null;
      ch.presetId = track.instrument.presetId;
    }
    this.syncEffects(ch, track);
    ch.channel.volume.value = track.volumeDb;
    ch.channel.pan.value = track.pan;
    ch.channel.mute = track.mute;
    ch.channel.solo = track.solo;
  }

  /** Effektkette abgleichen: Aufbau ändern → neu verkabeln, sonst nur Parameter übernehmen. */
  private syncEffects(ch: TrackChannel, track: Track): void {
    const active = track.effects.filter((e) => e.enabled);
    const sig = active.map((e) => `${e.id}:${e.type}`).join('|');
    const bpm = this.project.bpm;
    if (sig !== ch.chainSig) {
      const keep = new Map(ch.effects.map((e) => [e.id, e]));
      const next: TrackChannel['effects'] = [];
      for (const e of active) {
        const existing = keep.get(e.id);
        if (existing && existing.type === e.type) {
          keep.delete(e.id);
          next.push(existing);
        } else {
          const node = createEffect(e.type, e.params, bpm);
          if (node) next.push({ id: e.id, type: e.type, node });
        }
      }
      keep.forEach((e) => e.node.dispose());
      ch.insert.disconnect();
      next.forEach((e) => e.node.output.disconnect());
      let prev: Tone.ToneAudioNode = ch.insert;
      for (const e of next) {
        prev.connect(e.node.input);
        prev = e.node.output;
      }
      prev.connect(ch.fade);
      ch.effects = next;
      ch.chainSig = sig;
    }
    for (const e of ch.effects) {
      const data = active.find((x) => x.id === e.id);
      if (data) e.node.update(data.params, bpm);
    }
  }

  /** Lautstärke-Automation je Scheduler-Fenster (nur in der Zeitleiste) und Pad-Taktgrenzen. */
  private automate(from: Tick, to: Tick, time: number, endTime: number): void {
    const state = this.playState;
    if (state?.mode === 'pads' && from % ticksPerBar(this.project.timeSig) === 0) this.padBoundary(state.runtime, from, time);
    for (const track of this.project.tracks) {
      const ch = this.channels.get(track.id);
      if (!ch) continue;
      const pts = track.automation.volume;
      if (!state || state.mode !== 'arrangement' || pts.length === 0) {
        ch.fade.gain.setValueAtTime(1, time);
        continue;
      }
      const a = automationGain(pts, songPosition(state, from));
      const b = automationGain(pts, songPosition(state, to));
      ch.fade.gain.setValueAtTime(a, time);
      ch.fade.gain.linearRampToValueAtTime(b, endTime);
    }
  }

  // ── Loopstation ──────────────────────────────────────────────────────

  /** Taktgrenze im Scheduler: wartende Pad-Wünsche ausführen, Performance mitschreiben. */
  private padBoundary(rt: PadRuntime, tick: Tick, time: number): void {
    if (this.perfPendingStart) {
      this.perfLog = { from: tick, activeAtStart: [...rt.active.values()], events: [] };
      this.perfPendingStart = false;
    }
    if (rt.pending.size === 0) return;
    const { started, stopped } = applyBoundary(rt, tick);
    if (this.perfLog) {
      for (const pad of stopped) this.perfLog.events.push({ tick, type: 'stop', pad });
      for (const pad of started) this.perfLog.events.push({ tick, type: 'start', pad });
    }
    const snap = this.snapshotPads();
    Tone.getDraw().schedule(() => {
      this.padView = snap;
      this.emit();
    }, time);
  }

  private snapshotPads(): PadSnapshot {
    const rt = this.padRuntime;
    return {
      active: [...rt.active.values()].map((p) => ({ ...p })),
      pending: [...rt.pending].map(([clipId, r]) => ({ clipId, action: r.action })),
    };
  }

  private padState(): PadsPlayState | null {
    return this.playState?.mode === 'pads' ? this.playState : null;
  }

  /** Transport im Pad-Modus starten (falls nicht schon aktiv). */
  async startPads(opts: { forceClick?: boolean } = {}): Promise<void> {
    if (this.padState()) {
      if (opts.forceClick !== undefined) this.padState()!.forceClick = opts.forceClick;
      return;
    }
    this.padRuntime = createPadRuntime();
    this.padView = { active: [], pending: [] };
    await this.play({ mode: 'pads', runtime: this.padRuntime, forceClick: opts.forceClick });
  }

  /** Pad drücken: Start/Stopp zum nächsten Takt (oder Wunsch zurücknehmen). */
  async togglePad(clipId: string, mode: PadMode): Promise<void> {
    if (!this.padState()) await this.startPads();
    requestToggle(this.padRuntime, clipId, mode);
    this.padView = { ...this.padView, pending: this.snapshotPads().pending };
    this.emit();
  }

  stopAllPads(): void {
    if (!this.padState()) return;
    requestStopAll(this.padRuntime);
    this.padView = { ...this.padView, pending: this.snapshotPads().pending };
    this.emit();
  }

  /** Pad sofort als laufend eintragen, mit Start in der Vergangenheit (nahtlos nach Live-Aufnahme). */
  startPadAt(clipId: string, mode: PadMode, startTick: Tick): void {
    if (!this.padState()) return;
    const pad = { clipId, mode, startTick };
    this.padRuntime.active.set(clipId, pad);
    this.padRuntime.pending.delete(clipId);
    this.perfLog?.events.push({ tick: startTick, type: 'start', pad });
    this.padView = this.snapshotPads();
    this.emit();
  }

  setPadsMuted(muted: boolean, forceClick?: boolean): void {
    const s = this.padState();
    if (!s) return;
    s.mutePads = muted;
    if (forceClick !== undefined) s.forceClick = forceClick;
  }

  pads(): PadSnapshot {
    return this.padState() ? this.padView : { active: [], pending: [] };
  }

  /** Performance-Aufnahme beginnt an der nächsten Taktgrenze. */
  startPerformance(): void {
    this.perfLog = null;
    this.perfPendingStart = true;
  }

  /** Performance beenden: liefert Mitschnitt (Ende = nächste Taktgrenze) oder null. */
  stopPerformance(): { from: Tick; to: Tick; activeAtStart: ActivePad[]; events: PerfEvent[]; activeAtEnd: ActivePad[] } | null {
    this.perfPendingStart = false;
    const log = this.perfLog;
    this.perfLog = null;
    const g = this.globalTick();
    if (!log || g === null) return null;
    const bar = ticksPerBar(this.project.timeSig);
    const to = Math.max(log.from + bar, nextBoundary(g, bar));
    return { ...log, to, activeAtEnd: [...this.padRuntime.active.values()] };
  }

  get performanceRunning(): boolean {
    return this.perfPendingStart || this.perfLog !== null;
  }

  /** Aktuelle Pegel (dBFS) aller Spuren und des Masters – für die Anzeigen im Mixer. */
  levels(): Levels {
    const tracks: Record<TrackId, number> = {};
    for (const [id, ch] of this.channels) tracks[id] = toDb(ch.meter.getValue());
    return { tracks, master: this.masterMeter ? toDb(this.masterMeter.getValue()) : -Infinity };
  }

  private trigger(ev: ScheduledEvent, time: number): void {
    const now = Tone.immediate();
    if (ev.kind === 'click') {
      if (!catchUp(time, 0.03, now, false)) return;
      this.click?.triggerAttackRelease(ev.accent ? 1760 : 1175, 0.03, time, ev.accent ? 1 : 0.6);
      return;
    }
    const ch = this.channels.get(ev.trackId);
    if (!ch) return;
    const sustained = this.project.tracks.find((t) => t.id === ev.trackId)?.kind !== 'drums';
    const slot = catchUp(time, ticksToSeconds(ev.duration, this.project.bpm), now, sustained);
    if (slot) ch.voice.play(ev.pitch, slot.duration, slot.time, ev.velocity);
  }

  async play(state: PlayState): Promise<void> {
    await this.ensureStarted();
    const transport = Tone.getTransport();
    if (transport.state === 'started') this.stopInternal();
    this.playState = state;
    if (state.mode === 'pads') this.padRuntime = state.runtime;
    transport.ticks = 0;
    this.scheduler.start();
    transport.start('+0.05');
    this.emit();
  }

  /** Wechselt z. B. Loop an/aus, ohne die Wiedergabe neu zu starten. */
  updatePlayState(state: PlayState): void {
    if (this.playState) this.playState = state;
    this.emit();
  }

  stop(): void {
    this.stopInternal();
    this.emit();
  }

  private stopInternal(): void {
    const transport = Tone.getTransport();
    this.scheduler.stop();
    transport.stop();
    transport.cancel();
    this.playState = null;
    this.padRuntime = createPadRuntime();
    this.padView = { active: [], pending: [] };
    this.perfLog = null;
    this.perfPendingStart = false;
    const now = Tone.now();
    for (const ch of this.channels.values()) {
      ch.voice.releaseAll(now);
      ch.fade.gain.cancelScheduledValues(now);
      ch.fade.gain.setValueAtTime(1, now);
    }
  }

  get isPlaying(): boolean {
    return this.playState !== null;
  }

  get currentPlayState(): PlayState | null {
    return this.playState;
  }

  /** Hörbare Song-Position in der Zeitleiste (nur bei Arrangement-Wiedergabe). */
  songTick(): Tick | null {
    if (!this.playState || this.playState.mode !== 'arrangement' || !this.ready) return null;
    if (Tone.getTransport().state !== 'started') return null;
    return songPosition(this.playState, Math.max(0, Tone.getTransport().getTicksAtTime(Tone.immediate())));
  }

  /** Hörbare Position (ohne Look-ahead) innerhalb eines Clips. */
  playheadTick(clipId: ClipId | null): Tick | null {
    if (!this.playState || this.playState.mode !== 'clips' || !this.ready || !clipId) return null;
    const transport = Tone.getTransport();
    if (transport.state !== 'started') return null;
    const global = transport.getTicksAtTime(Tone.immediate()) - (this.playState.offset ?? 0);
    if (!this.playState.clipIds.includes(clipId)) return null;
    const clip = this.project.clips[clipId];
    return clip && global >= 0 ? clipPosition(global, clip.length, this.playState.loop) : null;
  }

  /** Globaler, hörbarer Transport-Tick (inkl. Vorzähler) oder null, wenn gestoppt. */
  globalTick(): Tick | null {
    if (!this.playState || Tone.getTransport().state !== 'started') return null;
    return Tone.getTransport().getTicksAtTime(Tone.immediate());
  }

  /** Transport-Tick zu einer Kontextzeit (Sekunden). */
  ticksAtTime(time: number): number {
    return Tone.getTransport().getTicksAtTime(time);
  }

  /** Geschätzte Ausgabelatenz der Audiokarte in Sekunden. */
  outputLatency(): number {
    const raw = Tone.getContext().rawContext as AudioContext;
    return (raw.baseLatency ?? 0) + (raw.outputLatency ?? 0);
  }

  /** Klicks zu festen Kontextzeiten (Latenz-Kalibrierung). */
  async clicksAt(times: number[]): Promise<void> {
    await this.ensureStarted();
    for (const t of times) this.click?.triggerAttackRelease(1760, 0.03, t, 1);
  }

  /**
   * Vorhören eines Tons. `edit`: Rückmeldung beim Bearbeiten (Note setzen/verschieben, Schritt setzen) –
   * entfällt während der Wiedergabe, dort ist die Änderung ohnehin zu hören. Bewusstes Vorhören
   * (Klaviatur, Drum-Name) klingt immer, über eine eigene Stimme der Spur.
   */
  async preview(trackId: TrackId, pitch: number, velocity = 0.8, durationSec = 0.35, opts: { edit?: boolean } = {}): Promise<void> {
    if (!this.opts.previews() || (opts.edit && this.isPlaying)) return;
    await this.ensureStarted();
    const ch = this.channels.get(trackId);
    if (!ch) return;
    if (!ch.previewVoice) {
      ch.previewVoice = getPreset(ch.presetId).create();
      ch.previewVoice.output.connect(ch.insert);
    }
    ch.previewVoice.play(pitch, durationSec, Tone.now(), velocity);
  }

  /** Spielt die Vorhör-Phrase eines Presets, ohne eine Spur zu verändern. */
  async previewPreset(presetId: string): Promise<void> {
    if (!this.opts.previews()) return;
    await this.ensureStarted();
    for (const [id, p] of this.presetPreviews) {
      if (id !== presetId) {
        clearTimeout(p.timer);
        p.voice.releaseAll();
        p.voice.dispose();
        this.presetPreviews.delete(id);
      }
    }
    let entry = this.presetPreviews.get(presetId);
    if (!entry) {
      const voice = getPreset(presetId).create();
      voice.output.connect(this.master!);
      entry = { voice, timer: 0 };
      this.presetPreviews.set(presetId, entry);
    }
    clearTimeout(entry.timer);
    const preset = getPreset(presetId);
    const start = Tone.now() + 0.03;
    const single = preset.previewNotes.every((c) => c.length === 1);
    const step = preset.previewStep ?? (single ? 0.22 : 1);
    preset.previewNotes.forEach((chord, i) => {
      const dur = step * 0.9;
      for (const pitch of chord) entry!.voice.play(pitch, dur, start + i * step, 0.8);
    });
    const total = step * preset.previewNotes.length + 3;
    const e = entry;
    e.timer = window.setTimeout(() => {
      e.voice.dispose();
      this.presetPreviews.delete(presetId);
    }, total * 1000);
  }

  /**
   * Probehören im Aufnahme-Dialog: erkannte Noten mit einem Preset und/oder die Aufnahme selbst, zeitgleich.
   * Unabhängig vom Vorhör-Schalter (man drückt ausdrücklich ▶). `onEnd` kommt nach dem Ende oder Abbruch.
   */
  async audition(o: {
    presetId: string;
    notes: { pitch: number; time: number; duration: number; velocity: number }[];
    /** Aufnahme; `offset` = Sekunde der Aufnahme, die zu Zeit 0 gehört (negativ = später einsetzen). */
    recording?: { samples: Float32Array; sampleRate: number; offset: number };
    duration: number;
    onEnd?: () => void;
  }): Promise<void> {
    await this.ensureStarted();
    this.stopAudition();
    const start = Tone.now() + 0.08;
    const voice = o.notes.length ? getPreset(o.presetId).create() : null;
    if (voice) {
      voice.output.connect(this.master!);
      for (const n of o.notes) voice.play(n.pitch, n.duration, start + n.time, n.velocity);
    }
    let source: AudioBufferSourceNode | null = null;
    if (o.recording) {
      const raw = Tone.getContext().rawContext as unknown as BaseAudioContext;
      const { samples, sampleRate, offset } = o.recording;
      const buffer = raw.createBuffer(1, Math.max(1, samples.length), sampleRate);
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
      source = raw.createBufferSource();
      source.buffer = buffer;
      Tone.connect(source, this.master!);
      if (offset >= 0) source.start(start, offset, o.duration);
      else source.start(start - offset, 0, Math.max(0.01, o.duration + offset));
    }
    const a = { voice, source, onEnd: o.onEnd, timer: 0 };
    a.timer = window.setTimeout(() => this.stopAudition(), (o.duration + 0.2) * 1000);
    this.auditioning = a;
  }

  stopAudition(): void {
    const a = this.auditioning;
    if (!a) return;
    this.auditioning = null;
    clearTimeout(a.timer);
    a.voice?.releaseAll();
    try {
      a.source?.stop();
    } catch {
      // noch nicht gestartet oder schon vorbei
    }
    a.source?.disconnect();
    const voice = a.voice;
    if (voice) window.setTimeout(() => voice.dispose(), 1500); // Release ausklingen lassen
    a.onEnd?.();
  }

  /** Laufende Klang-Vorschauen sofort beenden (z. B. wenn das Vorhören ausgeschaltet wird). */
  stopPreviews(): void {
    for (const p of this.presetPreviews.values()) {
      clearTimeout(p.timer);
      p.voice.releaseAll();
      const voice = p.voice;
      window.setTimeout(() => voice.dispose(), 1000); // Release ausklingen lassen
    }
    this.presetPreviews.clear();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  dispose(): void {
    this.stopInternal();
    this.unsubscribe?.();
    for (const ch of this.channels.values()) disposeChannel(ch);
    this.channels.clear();
    for (const p of this.presetPreviews.values()) {
      clearTimeout(p.timer);
      p.voice.dispose();
    }
    this.presetPreviews.clear();
    this.click?.dispose();
    this.master?.dispose();
    this.limiter?.dispose();
    this.masterMeter?.dispose();
  }
}

/** Vorlauf der Planung (s): sichtbar knapp, damit Vorhören und Änderungen sofort wirken. */
const LOOKAHEAD_VISIBLE = 0.1;
/**
 * Verdeckt (anderes Programm/Tab im Vordergrund) drosselt der Browser die Seite, der Planer kommt bis
 * ≈ 0,5 s zu spät. Mit größerem Vorlauf liegen die Noten rechtzeitig im Audio-Thread.
 */
const LOOKAHEAD_HIDDEN = 1;

function disposeChannel(ch: TrackChannel): void {
  ch.voice.dispose();
  ch.previewVoice?.dispose();
  ch.effects.forEach((e) => e.node.dispose());
  ch.insert.dispose();
  ch.fade.dispose();
  ch.meter.dispose();
  ch.channel.dispose();
}

function toDb(v: number | number[]): number {
  const x = Array.isArray(v) ? Math.max(...v) : v;
  return Number.isFinite(x) ? x : -Infinity;
}
