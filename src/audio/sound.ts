/** Samples are named by semitones above C0, so 0.mp3 is MIDI 12 and 71.mp3 is B5. */
const TOP = 71;
const FADE_SECONDS = 0.2;

export type Sound = {
  unlock(): void;
  setOn(on: boolean): void;
  down(midi: number): void;
  up(midi: number): void;
  chord(midis: number[]): void;
};

export function sampleFor(midi: number): { file: number; rate: number } {
  const file = Math.min(Math.max(midi - 12, 0), TOP);
  return { file, rate: 2 ** ((midi - 12 - file) / 12) };
}

export function createSound(o: { context?: () => AudioContext; fetch?: typeof fetch } = {}): Sound {
  const makeContext = o.context ?? (() => new AudioContext());
  const load = o.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const buffers = new Map<number, AudioBuffer>();
  const held = new Map<number, GainNode>();
  const ringing = new Set<GainNode>();
  let ctx: AudioContext | undefined;
  let on = true;

  async function loadFile(c: AudioContext, file: number) {
    try {
      const res = await load(`./samples/${file}.mp3`);
      if (res.ok) buffers.set(file, await c.decodeAudioData(await res.arrayBuffer()));
    } catch {
      // the game works without sound; this note stays silent
    }
  }

  async function loadAll(c: AudioContext) {
    const files = Array.from({ length: TOP + 1 }, (_, i) => i);
    await Promise.all(files.slice(36).map((f) => loadFile(c, f)));
    await Promise.all(files.slice(0, 36).map((f) => loadFile(c, f)));
  }

  function play(midi: number): GainNode | undefined {
    const { file, rate } = sampleFor(midi);
    const buffer = buffers.get(file);
    if (!on || !ctx || !buffer) return;
    const gain = ctx.createGain();
    gain.gain.value = 0.6; // headroom for a four-note chord
    gain.connect(ctx.destination);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(gain);
    source.onended = () => ringing.delete(gain);
    source.start();
    ringing.add(gain);
    return gain;
  }

  const fade = (gain: GainNode) => {
    if (ctx) gain.gain.setTargetAtTime(0, ctx.currentTime, FADE_SECONDS / 3);
  };

  const up = (midi: number) => {
    const gain = held.get(midi);
    if (gain) fade(gain);
    held.delete(midi);
  };

  return {
    unlock() {
      try {
        if (!ctx) {
          ctx = makeContext();
          void loadAll(ctx);
        }
        ctx.resume().catch(() => {});
      } catch {
        // no audio support: stay silent
      }
    },
    setOn(value) {
      on = value;
      if (!on) ringing.forEach(fade);
    },
    down(midi) {
      up(midi);
      const gain = play(midi);
      if (gain) held.set(midi, gain);
    },
    up,
    chord: (midis) => midis.forEach(play),
  };
}
