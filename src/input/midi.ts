export type MidiHandlers = {
  down(note: number): void;
  up(note: number): void;
  devices(names: string[]): void;
  lost(): void;
};
export type MidiStatus = 'ready' | 'unsupported' | 'denied';
type MidiNav = Pick<Navigator, 'permissions'> & { requestMIDIAccess?: Navigator['requestMIDIAccess'] };

export function decode(data: Uint8Array): { type: 'down' | 'up'; note: number } | null {
  if (data.length < 3) return null;
  const kind = data[0] & 0xf0;
  // Many keyboards send key-up as a key-down with velocity 0.
  if (kind === 0x90 && data[2] > 0) return { type: 'down', note: data[1] };
  if (kind === 0x80 || kind === 0x90) return { type: 'up', note: data[1] };
  return null;
}

export async function connectMidi(h: MidiHandlers, nav: MidiNav = navigator): Promise<MidiStatus> {
  if (!nav.requestMIDIAccess) return 'unsupported';
  let access: MIDIAccess;
  try {
    access = await nav.requestMIDIAccess({ sysex: false });
  } catch {
    return 'denied';
  }

  let known = new Set<string>();
  const refresh = () => {
    const live = [...access.inputs.values()].filter((i) => i.state === 'connected');
    for (const i of live) {
      i.onmidimessage = (e) => {
        const key = e.data && decode(e.data);
        if (key) h[key.type](key.note);
      };
    }
    const ids = new Set(live.map((i) => i.id));
    const lost = [...known].some((id) => !ids.has(id));
    known = ids;
    if (lost) h.lost();
    h.devices(live.map((i) => i.name ?? 'MIDI keyboard'));
  };
  access.onstatechange = refresh;
  refresh();
  return 'ready';
}

/** True when the browser will connect without asking, so no click is needed. */
export async function midiAlreadyAllowed(nav: MidiNav = navigator): Promise<boolean> {
  try {
    // TypeScript's PermissionName leaves out 'midi'.
    return (await nav.permissions.query({ name: 'midi' as PermissionName })).state === 'granted';
  } catch {
    return false;
  }
}
