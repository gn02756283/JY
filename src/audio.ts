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
// ───── 招式音效：濾波噪音加低頻 ─────
let nb: AudioBuffer | null = null;
function noiz(d: number, v: number, f0: number, f1: number, at = 0, q = 0.9, type: BiquadFilterType = 'bandpass', atk = 0.02) {
  if (muted) return; try { const c = ctx(), t = c.currentTime + at; if (!nb) { nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d + 0.03); } catch { /* 沒有聲音裝置 */ }
}
export const sfx = {
  charge: (d = 1) => { noiz(d, 0.22, 180, 1400, 0, 1.4, 'bandpass', d * 0.8); tone(70, d, 0.28, 'sine', 0, 2.2); },
  whoosh: (k = 1) => noiz(0.34, 0.55 * k, 500, 3200, 0, 0.8), slash: () => { noiz(0.2, 0.6, 5200, 900, 0, 1.2, 'bandpass', 0.008); tone(1900, 0.22, 0.09, 'sawtooth', 0, 0.6); },
  zap: (i: number) => { tone(1300 + i * 170, 0.2, 0.2, 'triangle', 0, 0.35); noiz(0.12, 0.25, 6000, 2000, 0, 1, 'bandpass', 0.004); },
  hit: (k = 1) => { noiz(0.28, 0.5 * k, 1500, 120, 0, 0.6, 'lowpass', 0.004); tone(150, 0.26, 0.6 * k, 'sine', 0, 0.35); },
  boom: () => { noiz(1.1, 0.95, 900, 50, 0, 0.5, 'lowpass', 0.005); tone(92, 1, 0.95, 'sine', 0, 0.3); tone(46, 1.2, 0.7, 'triangle', 0.02, 0.6); },
  roar: () => { for (const [f, a] of [[88, 0], [132, 0.03], [176, 0.06]]) tone(f, 1.15, 0.22, 'sawtooth', a, 0.62); noiz(1.1, 0.55, 420, 190, 0, 2.2, 'bandpass', 0.15); },
  bell: (i: number) => pluck(PENTA[i % 8] / 2, 0),
};
