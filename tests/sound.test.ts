import { expect, test, vi } from 'vitest';
import { createSound, sampleFor } from '../src/audio/sound';

test('maps notes to samples and repitches above the top one', () => {
  expect(sampleFor(60)).toEqual({ file: 48, rate: 1 });
  expect(sampleFor(83)).toEqual({ file: 71, rate: 1 });
  expect(sampleFor(95)).toEqual({ file: 71, rate: 2 });
});

function fakeContext() {
  const started: number[] = [];
  const faded: number[] = [];
  const context = {
    currentTime: 0,
    state: 'running',
    destination: {},
    resume: async () => {},
    decodeAudioData: async () => ({}),
    createGain: () => ({
      gain: { value: 1, setTargetAtTime: (v: number) => void faded.push(v) },
      connect: () => {},
    }),
    createBufferSource: () => ({
      buffer: null,
      playbackRate: { value: 1 },
      connect: (node: unknown) => node,
      start: () => void started.push(1),
      stop: () => {},
      onended: null,
    }),
  };
  return { started, faded, make: () => context as unknown as AudioContext };
}
const okFetch = (async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })) as unknown as typeof fetch;

test('plays loaded notes and fades one when its key comes up', async () => {
  const { started, faded, make } = fakeContext();
  const sound = createSound({ context: make, fetch: okFetch });
  sound.unlock();
  await vi.waitFor(() => {
    sound.down(60);
    expect(started.length).toBeGreaterThan(0);
  });
  sound.up(60);
  expect(faded).toContain(0);
  const before = started.length;
  sound.chord([60, 64, 67]);
  expect(started.length).toBe(before + 3);
});

test('stays silent while off', async () => {
  const { started, make } = fakeContext();
  const sound = createSound({ context: make, fetch: okFetch });
  sound.unlock();
  await vi.waitFor(() => {
    sound.down(60);
    expect(started.length).toBeGreaterThan(0);
  });
  const before = started.length;
  sound.setOn(false);
  sound.down(64);
  sound.chord([60, 64, 67]);
  expect(started.length).toBe(before);
});

test('a failed download or missing audio support never throws', async () => {
  const failing = (() => Promise.reject(new Error('offline'))) as unknown as typeof fetch;
  const noAudio = () => { throw new Error('no audio'); };
  for (const sound of [createSound({ context: fakeContext().make, fetch: failing }), createSound({ context: noAudio, fetch: okFetch })]) {
    expect(() => {
      sound.unlock();
      sound.down(60);
      sound.up(60);
      sound.chord([60, 64, 67]);
    }).not.toThrow();
    await new Promise((r) => setTimeout(r, 10)); // an unhandled rejection here fails the run
  }
});
