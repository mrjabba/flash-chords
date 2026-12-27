import { connectMidi } from './input/midi';

// Temporary readout for the hardware check; replaced by the game.
const app = document.getElementById('app')!;
app.innerHTML = `<main style="font:20px system-ui;padding:24px">
<h1>Keyboard check</h1><button id="go" style="font:inherit;padding:12px 20px">Connect</button>
<p>Status: <b id="status">not connected</b></p><p>Keyboards: <b id="names">none</b></p>
<p>Keys down: <b id="keys" style="font-size:40px"></b></p></main>`;
const el = (id: string) => document.getElementById(id)!;
const held = new Set<number>();
const show = () => (el('keys').textContent = [...held].sort((a, b) => a - b).join(' '));

el('go').onclick = async () => {
  el('status').textContent = await connectMidi({
    down: (n) => (held.add(n), show()),
    up: (n) => (held.delete(n), show()),
    devices: (names) => (el('names').textContent = names.join(', ') || 'none'),
    lost: () => (held.clear(), show()),
  });
};
