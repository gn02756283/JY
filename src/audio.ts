// 全部用 WebAudio 即時合成，不需要音效檔
let ac: AudioContext | null = null, out: GainNode;
export let muted = false;
export const setMuted = (m: boolean) => { muted = m; };
function ctx() { if (!ac) { ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0.5; out.connect(ac.destination); } if (ac.state === 'suspended') void ac.resume(); return ac; }
function tone(f: number, d: number, v: number, type: OscillatorType = 'triangle', at = 0, slide = 1) {
  if (muted) return; try { const c = ctx(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * slide, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.02); } catch { /* 沒有聲音裝置 */ }
}
const PENTA = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
export const snd = {
  hop: (i: number) => { tone(240 + (i % 6) * 26, 0.09, 0.5, 'triangle', 0, 0.55); tone(1150, 0.03, 0.09, 'square'); },
  splash: () => { tone(520, 0.24, 0.16, 'sine', 0, 0.45); tone(760, 0.16, 0.1, 'sine', 0.06, 0.5); },
  tick: () => tone(1500 + Math.random() * 700, 0.03, 0.13, 'square'),
  dice: () => { tone(196, 0.16, 0.55, 'triangle', 0, 0.6); [0, 2, 4].forEach((n, i) => pluck(PENTA[n + 1], 0.02 + i * 0.05)); },
  choose: () => pluck(PENTA[4], 0), arrive: () => [2, 4, 5, 7].forEach((n, i) => pluck(PENTA[n], i * 0.1)), end: () => { pluck(PENTA[1], 0); pluck(PENTA[3], 0.08); },
};
function pluck(f: number, at: number) { tone(f, 0.75, 0.3, 'triangle', at); tone(f * 2, 0.35, 0.1, 'sine', at); tone(f * 3.01, 0.12, 0.05, 'sine', at); }
