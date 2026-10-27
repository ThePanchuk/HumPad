import * as Tone from 'tone';
import { PitchDetector } from 'pitchy';
import { freqToMidi } from './analyze';

// Mikrofon-Aufnahme im selben AudioContext wie die Wiedergabe. Ein AudioWorklet
// liefert die Rohdaten mit Sample-Zeitstempel (currentFrame), damit jede Probe
// exakt einer Transport-Position zugeordnet werden kann.

const WORKLET = `
class HumPadCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.running = true;
    this.port.onmessage = (e) => { if (e.data === 'stop') this.running = false; };
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && this.running) this.port.postMessage({ frame: currentFrame, data: ch.slice(0) });
    return this.running;
  }
}
registerProcessor('humpad-capture', HumPadCapture);
`;

let workletLoaded: Promise<void> | null = null;

export class MicUnavailableError extends Error {}

export interface Recording {
  samples: Float32Array;
  sampleRate: number;
  /** Kontextzeit (Sekunden) des ersten Samples. */
  startTime: number;
}

export class MicRecorder {
  private chunks: { frame: number; data: Float32Array }[] = [];
  private recording = false;
  private live = new Float32Array(2048);
  private liveFill = 0;
  private detector = PitchDetector.forFloat32Array(2048);

  private constructor(
    private stream: MediaStream,
    private source: MediaStreamAudioSourceNode,
    private node: AudioWorkletNode,
    private sink: GainNode,
    readonly sampleRate: number,
  ) {
    node.port.onmessage = (e: MessageEvent<{ frame: number; data: Float32Array }>) => {
      const { frame, data } = e.data;
      if (this.recording) this.chunks.push({ frame, data });
      // Ringpuffer für die Live-Anzeige
      if (data.length >= this.live.length) this.live.set(data.subarray(data.length - this.live.length));
      else {
        this.live.copyWithin(0, data.length);
        this.live.set(data, this.live.length - data.length);
      }
      this.liveFill = Math.min(this.live.length, this.liveFill + data.length);
    };
  }

  /** Fragt das Mikrofon an (Browser-Rückfrage). Wirft MicUnavailableError mit verständlicher Meldung. */
  static async open(): Promise<MicRecorder> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new MicUnavailableError('This browser does not offer microphone access here.');
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      });
    } catch (e) {
      const name = (e as DOMException).name;
      throw new MicUnavailableError(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Microphone access was not allowed.'
          : name === 'NotFoundError'
            ? 'No microphone was found.'
            : `The microphone could not be opened (${name}).`,
      );
    }
    await Tone.start();
    const ctx = Tone.getContext();
    if (!workletLoaded) {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      // Direkt am AudioContext laden: Tones addAudioWorkletModule lädt je Kontext nur ein einziges Modul und
      // ignoriert jede weitere URL – war z. B. schon der BitCrusher (Triangle-Klang) da, fehlte dieses Worklet.
      workletLoaded = (ctx.rawContext as unknown as BaseAudioContext).audioWorklet.addModule(url);
    }
    await workletLoaded;
    const source = ctx.createMediaStreamSource(stream);
    const node = ctx.createAudioWorkletNode('humpad-capture', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
    // Stummer Abfluss: das Worklet wird nur verarbeitet, wenn es am Ausgang hängt.
    const sink = ctx.createGain();
    sink.gain.value = 0;
    source.connect(node);
    node.connect(sink);
    sink.connect(ctx.rawContext.destination as unknown as AudioNode);
    return new MicRecorder(stream, source, node, sink, ctx.sampleRate);
  }

  /** Vom Gerät gemeldete Eingangslatenz (Sekunden), falls bekannt. */
  inputLatency(): number {
    const settings = this.stream.getAudioTracks()[0]?.getSettings() as MediaTrackSettings & { latency?: number };
    return typeof settings?.latency === 'number' ? settings.latency : 0;
  }

  start(): void {
    this.chunks = [];
    this.recording = true;
  }

  stop(): Recording {
    this.recording = false;
    const chunks = this.chunks;
    this.chunks = [];
    if (chunks.length === 0) return { samples: new Float32Array(0), sampleRate: this.sampleRate, startTime: 0 };
    const first = chunks[0].frame;
    const last = chunks[chunks.length - 1];
    const samples = new Float32Array(last.frame + last.data.length - first);
    for (const c of chunks) samples.set(c.data, c.frame - first);
    return { samples, sampleRate: this.sampleRate, startTime: first / this.sampleRate };
  }

  /** Aktuelle Tonhöhe und Pegel für die Anzeige während der Aufnahme. */
  livePitch(): { midi: number | null; level: number } {
    if (this.liveFill < this.live.length) return { midi: null, level: 0 };
    let s = 0;
    for (let i = 0; i < this.live.length; i++) s += this.live[i] * this.live[i];
    const level = Math.sqrt(s / this.live.length);
    const [freq, clarity] = this.detector.findPitch(this.live, this.sampleRate);
    const midi = level > 0.01 && clarity > 0.85 && freq > 60 && freq < 1200 ? freqToMidi(freq) : null;
    return { midi, level };
  }

  close(): void {
    this.recording = false;
    this.node.port.postMessage('stop');
    this.source.disconnect();
    this.node.disconnect();
    this.sink.disconnect();
    this.stream.getTracks().forEach((t) => t.stop());
  }
}

/** Audiodatei (z. B. Sprachmemo) laden und auf einen Kanal mischen. */
export async function decodeAudioFile(file: File): Promise<Recording> {
  await Tone.start();
  const raw = Tone.getContext().rawContext as unknown as BaseAudioContext;
  const buf = await raw.decodeAudioData(await file.arrayBuffer());
  const samples = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < ch.length; i++) samples[i] += ch[i] / buf.numberOfChannels;
  }
  return { samples, sampleRate: buf.sampleRate, startTime: 0 };
}
