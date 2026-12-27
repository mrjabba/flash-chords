import { expect, test, vi } from 'vitest';
import { connectMidi, decode, midiAlreadyAllowed } from '../src/input/midi';

test('decodes notes on any channel and ignores the rest', () => {
  expect(decode(new Uint8Array([0x90, 60, 80]))).toEqual({ type: 'down', note: 60 });
  expect(decode(new Uint8Array([0x93, 60, 0]))).toEqual({ type: 'up', note: 60 });
  expect(decode(new Uint8Array([0x81, 60, 40]))).toEqual({ type: 'up', note: 60 });
  expect(decode(new Uint8Array([0xb0, 64, 127]))).toBeNull();
  expect(decode(new Uint8Array([0xf8]))).toBeNull();
});

type FakeInput = { id: string; name: string; state: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null };
const input = (id: string): FakeInput => ({ id, name: `Piano ${id}`, state: 'connected', onmidimessage: null });

async function setup(...inputs: FakeInput[]) {
  const access = { inputs: new Map(inputs.map((i) => [i.id, i])), onstatechange: null as (() => void) | null };
  const h = { down: vi.fn(), up: vi.fn(), devices: vi.fn(), lost: vi.fn() };
  // @ts-expect-error a fake with only the parts connectMidi uses
  const status = await connectMidi(h, { requestMIDIAccess: async () => access });
  const send = (i: FakeInput, ...bytes: number[]) => i.onmidimessage?.({ data: new Uint8Array(bytes) });
  return { access, h, status, send };
}

test('reports a browser without Web MIDI and a refused request', async () => {
  const h = { down: vi.fn(), up: vi.fn(), devices: vi.fn(), lost: vi.fn() };
  // @ts-expect-error a fake navigator
  expect(await connectMidi(h, {})).toBe('unsupported');
  // @ts-expect-error a fake navigator
  expect(await connectMidi(h, { requestMIDIAccess: () => Promise.reject(new Error('no')) })).toBe('denied');
});

test('listens to every input', async () => {
  const [a, b] = [input('a'), input('b')];
  const { h, status, send } = await setup(a, b);
  expect(status).toBe('ready');
  expect(h.devices).toHaveBeenLastCalledWith(['Piano a', 'Piano b']);
  send(a, 0x90, 60, 80);
  send(b, 0x90, 64, 80);
  send(b, 0x80, 64, 0);
  expect(h.down.mock.calls).toEqual([[60], [64]]);
  expect(h.up.mock.calls).toEqual([[64]]);
});

test('listens to a keyboard plugged in later', async () => {
  const { access, h, send } = await setup();
  const late = input('late');
  access.inputs.set('late', late);
  access.onstatechange?.();
  expect(h.devices).toHaveBeenLastCalledWith(['Piano late']);
  send(late, 0x90, 60, 80);
  expect(h.down).toHaveBeenCalledWith(60);
  expect(h.lost).not.toHaveBeenCalled();
});

test('reports an unplugged keyboard once, though the browser says it twice', async () => {
  const [a, b] = [input('a'), input('b')];
  const { access, h } = await setup(a, b);
  a.state = 'disconnected';
  access.onstatechange?.();
  access.onstatechange?.();
  expect(h.lost).toHaveBeenCalledTimes(1);
  expect(h.devices).toHaveBeenLastCalledWith(['Piano b']);
});

test('knows whether permission was already given', async () => {
  const nav = (query: () => Promise<unknown>) => ({ permissions: { query } });
  // @ts-expect-error a fake navigator
  expect(await midiAlreadyAllowed(nav(async () => ({ state: 'granted' })))).toBe(true);
  // @ts-expect-error a fake navigator
  expect(await midiAlreadyAllowed(nav(async () => ({ state: 'prompt' })))).toBe(false);
  // @ts-expect-error a fake navigator
  expect(await midiAlreadyAllowed(nav(() => Promise.reject(new TypeError('unknown name'))))).toBe(false);
});
