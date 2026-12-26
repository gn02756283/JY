import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { air } from '../surface';
import { clamp, lerp } from '../util';
import { U, hide, inkMode } from './glsl';
import { Particles } from './particles';
import { Dragon, buildShapes, set } from './shapes';
import { Dummy, buildStage } from './stage';
import { Hero } from './hero';
import { MOVES } from './moves';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Anim = { t: number; d: number; f: (u: number) => void; ok: () => void };
export interface Env { scene: THREE.Scene; camera: THREE.PerspectiveCamera; ctl: OrbitControls; mat: THREE.Material; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; glow: { strength: number }; lite: boolean; calm: boolean; title(style: string, name: string, color: string): void; changed(): void }

/** 試招式：自成一格的場景與時間軸，不觸及大地圖的狀態 */
export class Arena {
  readonly grp = new THREE.Group(); readonly fx = new THREE.Group(); readonly stage; readonly hero: Hero; readonly foes: Dummy[]; readonly P: Particles; readonly S; readonly dragon: Dragon;
  on = false; busy = false; speed = 1; amount = 1; auto = true; loop = false; t = 0; last = 0;
  private anims: Anim[] = []; private stop = 0; private flashK = 0; private shakeK = 0; private dimV = 0; private dimT = 0; private dimS = 4; private base; private gen = 0;
  private lamps = [0, 1].map(() => ({ p: V(), c: V(), r: 6, k: 0, decay: 3 })); private shot: { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; t: number; d: number } | null = null; private cp = V(); private ct = V(); private gust = 0;
  readonly lines;
  constructor(readonly e: Env) {
    this.stage = buildStage(e.mat, e.lite); this.grp.add(this.stage.grp, this.fx); this.hero = new Hero(e.mat, V(-3.7, 0.012, 0)); this.foes = [new Dummy(e.mat, 3.3, 0), new Dummy(e.mat, 4.6, -1.9), new Dummy(e.mat, 4.6, 1.9)];
    this.grp.add(this.hero.p.root, this.hero.p.blob, ...this.foes.map(f => f.root)); this.P = new Particles(e.lite ? 3200 : 6500, () => this.amount * (e.lite ? 0.55 : 1)); this.fx.add(this.P.mesh); this.S = buildShapes(this.fx); this.dragon = new Dragon(this.fx);
    // 全螢幕層跟着鏡頭
    this.lines = this.S.lines.take({ uA: 0, uK: 0 }); hide(this.lines); this.base = { sun: e.sun.intensity, hemi: e.hemi.intensity, env: e.scene.environmentIntensity, glow: e.glow.strength }; this.grp.visible = false; e.scene.add(this.grp);
  }
  // ───── 時間軸工具 ─────
  play(d: number, f: (u: number) => void) { return new Promise<void>(ok => this.anims.push({ t: 0, d, f, ok })); }
  wait(d: number) { return this.play(d, () => {}); }
  /** 令 hero 或任何物件的數值滑到目標 */
  to<T extends object>(o: T, k: keyof T, v: number, d: number, e = (u: number) => u * u * (3 - 2 * u)) { const a = o[k] as unknown as number; return this.play(d, u => { (o as Record<keyof T, unknown>)[k] = lerp(a, v, e(u)); }); }
  aim(x: number, y: number, z: number, d: number) { const a = this.hero.aim.clone(), b = V(x, y, z).normalize(); return this.play(d, u => { this.hero.aim.lerpVectors(a, b, u * u * (3 - 2 * u)).normalize(); }); }
  /** 運鏡：關閉時由玩家自行控制 */
  cam(p: THREE.Vector3, t: THREE.Vector3, d: number) { if (!this.auto || this.e.calm) return; const w = this.wideK(); this.shot = { p0: this.cp.clone(), t0: this.ct.clone(), p1: p.clone().sub(t).multiplyScalar(w).add(t), t1: t.clone(), t: 0, d }; }
  cut(p: THREE.Vector3, t: THREE.Vector3) { if (!this.auto || this.e.calm) return; this.cam(p, t, 0.001); }
  private wideK() { const a = this.e.camera.aspect; return a < 1.25 ? Math.min(2.2, 1.25 / a) : 1; }
  dim(k: number, s = 4) { this.dimT = k; this.dimS = s; }
  shake(k: number) { if (!this.e.calm) this.shakeK = Math.max(this.shakeK, k); }
  hold(s: number) { this.stop = Math.max(this.stop, s); }
  lamp(i: 0 | 1, p: THREE.Vector3, c: THREE.Color, k: number, r = 7, decay = 3) { const l = this.lamps[i]; l.p.copy(p); l.c.set(c.r, c.g, c.b); l.k = k; l.r = r; l.decay = decay; }
  rush(k: number, c: THREE.Color) { set(this.lines, { uA: this.e.calm ? 0 : k, uC0: c }); }
  /** 命中一刻的閃白，只閃一次並很快退去 */
  flash(c: THREE.Color, k = 0.7) { if (this.e.calm) return; set(this.lines, { uC1: c }); this.flashK = k * 0.8; }
  stopCam() { this.shot = null; }
  home(d = 0.9) { this.cam(V(1.2, 4.6, 14.8), V(0.3, 1.1, 0), d); }

  // ───── 進出 ─────
  enter() { this.on = true; this.grp.visible = true; this.reset(); this.cp.set(1.2, 4.6, 14.8); this.ct.set(0.3, 1.1, 0); const w = this.wideK(); this.cp.sub(this.ct).multiplyScalar(w).add(this.ct); this.e.camera.position.copy(this.cp); this.e.ctl.target.copy(this.ct); }
  leave() { this.on = false; (this.e.scene.fog as THREE.Fog).color.copy(this.haze); this.reset(); this.grp.visible = false; const e = this.e; e.sun.intensity = this.base.sun; e.hemi.intensity = this.base.hemi; e.scene.environmentIntensity = this.base.env; e.scene.backgroundIntensity = 1; e.glow.strength = this.base.glow; for (const c of air.uFc.value) c.set(0, 0, 0); }
  reset() { this.gen++; this.anims.length = 0; this.busy = false; this.dimT = this.dimV = this.stop = this.shakeK = this.gust = this.flashK = 0; this.shot = null; for (const l of this.lamps) l.k = 0; for (const k of Object.values(this.S)) for (const m of k.all) m.visible = false; this.lines.visible = true; set(this.lines, { uA: 0, uK: 0 }); this.dragon.hideAll(); this.P.clear(); this.hero.reset(); this.foes.forEach(f => f.reset()); this.e.ctl.enabled = true; }
  async cast(i: number) {
    if (this.busy || !this.on) return; const m = MOVES[i], g = ++this.gen; this.busy = true; this.last = i; this.e.changed(); this.e.title(m.style, m.name, m.css); this.cp.copy(this.e.camera.position); this.ct.copy(this.e.ctl.target); if (this.auto) this.e.ctl.enabled = false;
    await m.run(this); if (g !== this.gen) return; this.dim(0, 3); this.rush(0, new THREE.Color(1, 1, 1)); this.hero.reset(); this.home(0.8); await this.wait(0.85); if (g !== this.gen) return; this.busy = false; this.shot = null; this.e.ctl.enabled = true; this.e.changed();
    if (this.loop) { await this.wait(0.35); if (g === this.gen && this.loop) void this.cast((i + 1) % MOVES.length); }
  }
  /** 首次進場先編譯全部著色器，出招時不會卡頓 */
  warm(r: THREE.WebGLRenderer) { const on: THREE.Object3D[] = []; this.grp.traverse(o => { if (!o.visible) { o.visible = true; on.push(o); } }); r.compile(this.e.scene, this.e.camera); on.forEach(o => (o.visible = false)); this.grp.visible = this.on; }

  tick(raw: number) {
    const e = this.e; this.stop = Math.max(0, this.stop - raw); const dt = raw * this.speed * (this.stop > 0 ? 0.04 : 1); this.t += dt; U.uT.value = this.t;
    for (const a of this.anims.slice()) { if (!this.anims.includes(a)) continue; a.t += dt; const u = Math.min(1, a.t / a.d); a.f(u); if (u >= 1) { const i = this.anims.indexOf(a); if (i >= 0) this.anims.splice(i, 1); a.ok(); } }
    this.hero.tick(this.t); for (const f of this.foes) f.tick(dt); this.P.flush();
    // 天色壓暗，令光效突出；用完自動還原
    this.dimV += (this.dimT - this.dimV) * (1 - Math.exp(-dt * this.dimS)); const d = this.dimV; const n = Math.pow(1 - d, 1.5); U.uAmb.value = 0.3 + 0.7 * n; e.sun.intensity = this.base.sun * (0.05 + 0.95 * n); e.hemi.intensity = this.base.hemi * (0.35 + 0.65 * n); e.scene.environmentIntensity = this.base.env * (0.24 + 0.76 * n); e.scene.backgroundIntensity = 0.045 + 0.955 * n; e.glow.strength = this.base.glow + (0.1 + d * 0.14) * (0.4 + 0.6 * this.amount);
    this.flashK *= Math.exp(-raw * 17); set(this.lines, { uK: this.flashK > 0.01 ? this.flashK : 0 });
    this.gust += (Math.max(d, this.hero.wind * 0.8) - this.gust) * Math.min(1, dt * 3); this.stage.tick(this.t, dt, e.camera, this.gust, 1 - n);
    { const D = e.camera.position.distanceTo(e.ctl.target), f = e.scene.fog as THREE.Fog; f.near = 26 + D * 0.5; f.far = 190; f.color.setRGB(0.623 * (0.05 + 0.95 * n), 0.745 * (0.06 + 0.94 * n), 0.863 * (0.13 + 0.87 * n)); }
    this.lamps.forEach((l, i) => { air.uFp.value[i].set(l.p.x, l.p.y, l.p.z, l.r); air.uFc.value[i].copy(l.c).multiplyScalar(l.k); l.k *= Math.exp(-dt * l.decay); });
    // 鏡頭
    if (this.shot) { const s = this.shot; s.t += dt; const u = clamp(s.t / s.d), k = u * u * (3 - 2 * u); this.cp.lerpVectors(s.p0, s.p1, k); this.ct.lerpVectors(s.t0, s.t1, k); e.camera.position.copy(this.cp); e.ctl.target.copy(this.ct); }
    if (e.ctl.enabled) e.ctl.update(); else e.camera.lookAt(e.ctl.target);
    this.shakeK *= Math.exp(-dt * 7);
    if (this.shakeK > 0.002) { const q = this.shakeK, a = this.t * 60; this.off.set(Math.sin(a) * q, Math.sin(a * 1.3 + 1) * q, 0).applyQuaternion(e.camera.quaternion); e.camera.position.add(this.off); } else this.off.set(0, 0, 0);
    this.lines.position.copy(e.camera.position).add(this.v.set(0, 0, -2).applyQuaternion(e.camera.quaternion)); this.lines.quaternion.copy(e.camera.quaternion); const h = Math.tan(THREE.MathUtils.degToRad(e.camera.fov / 2)) * 2; this.lines.scale.set(h * e.camera.aspect, h, 1); set(this.lines, { uS: e.camera.aspect });
  }
  private haze = new THREE.Color(0xcfe0ef); private off = V(); private v = V();
  /** 繪製後還原震動位移，免得玩家控制鏡頭時逐漸偏移 */
  after() { this.e.camera.position.sub(this.off); }
  ink(hq: boolean) { inkMode(hq); }
}
