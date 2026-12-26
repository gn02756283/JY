import * as THREE from 'three';
import { sfx } from '../audio';
import { lerp, smooth } from '../util';
import type { Arena } from './arena';
import { col } from './glsl';
import { K, ball, rnd } from './particles';
import { set } from './shapes';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = (u: number) => u * u * (3 - 2 * u), out = (u: number) => 1 - (1 - u) ** 3;
type Kin = { hot: THREE.Color; mid: THREE.Color; deep: THREE.Color };
const kin = (h: number, m: number, d: number, k = 1.5): Kin => ({ hot: col(h, k), mid: col(m, 1.35), deep: col(d) });
const GOLD = kin(0xffe9a0, 0xffab1c, 0xd2500a), GRIEF = kin(0xb9d8ff, 0x7a55ff, 0x1a0d4e), IRON = kin(0xeaf5ff, 0x4f93dc, 0x1c3a68), PINK = kin(0xfff0f4, 0xff7fae, 0xc22a66), DUST = col(0xe6dcc6), DUST2 = col(0xb9ab92);
const PULSE: Kin[] = [kin(0xfff2c0, 0xffb020, 0xb85a00), kin(0xd8f6ff, 0x35b8ff, 0x0a4aa8), kin(0xffd9d0, 0xff4a30, 0x9a1408), kin(0xe2ffd8, 0x4fdc62, 0x0c6a2c), kin(0xf0dcff, 0xb060ff, 0x4a1494), kin(0xffffff, 0xc4ecff, 0x4a88b0)];

// ───── 共用：聚氣、命中、煙塵 ─────
function gather(c: Arena, at: () => THREE.Vector3, k: Kin, d: number, n = 90, r = 2.4) {
  const m = at(); c.P.emit({ n, kind: K.spark, at: () => m.clone().add(ball(rnd(r * 0.5, r))), mid: m, pull: 1, swirl: 2.6, life: [d * 0.35, d * 0.6], over: d * 0.65, size: [0.05, 0.11], end: 0.7, stretch: 0.9, c0: k.mid, c1: k.hot });
  c.P.emit({ n: n * 0.4, kind: K.glow, at: () => m.clone().add(ball(rnd(r * 0.4, r * 0.9))), mid: m, pull: 1, swirl: -2, life: [d * 0.4, d * 0.7], over: d * 0.6, size: [0.08, 0.18], end: 0.5, c0: k.mid, c1: k.hot });
}
function dust(c: Arena, x: number, z: number, n: number, sp: number, s = 0.4) { c.P.emit({ n, kind: K.smoke, at: () => V(x + rnd(-0.3, 0.3), 0.15, z + rnd(-0.3, 0.3)), vel: i => { const a = (i / n) * 6.283 + rnd(-0.2, 0.2); return V(Math.cos(a) * sp * rnd(0.6, 1.1), rnd(0.2, 0.9), Math.sin(a) * sp * rnd(0.6, 1.1)); }, drag: 3.2, life: [0.55, 1.05], size: [s * 0.6, s * 1.2], end: 1.7, spin: 0.8, c0: DUST, c1: DUST2, glow: 0 }); }
/** 命中：星芒、火花、衝擊環、地環、煙塵、照明、頓幀、震動 */
function impact(c: Arena, p: THREE.Vector3, k: Kin, f = 1, ground = true) {
  c.P.emit({ n: 1, kind: K.star, at: p, life: [0.2, 0.26], size: [1.5 * f, 1.8 * f], end: 0.5, spin: 1, c0: k.hot }); c.P.emit({ n: 2, kind: K.glow, at: p, life: [0.2, 0.3], size: [0.95 * f, 1.35 * f], end: 1.2, c0: k.mid.clone().multiplyScalar(0.6), c1: k.deep });
  c.P.emit({ n: 46 * f, kind: K.spark, at: p, vel: () => ball(rnd(3, 11) * (0.6 + 0.4 * f), 0.35).add(V(2.2 * f, 0, 0)), drag: 3.4, grav: 5, life: [0.25, 0.65], size: [0.05, 0.12], end: 0.3, stretch: 1.5, c0: k.hot, c1: k.mid }); c.P.emit({ n: 14 * f, kind: K.glow, at: p, vel: () => ball(rnd(0.6, 3), 0.5), drag: 2, grav: -0.6, life: [0.5, 1.1], size: [0.05, 0.12], end: 0.2, c0: k.hot, c1: k.mid });
  const r = c.S.ring.take({ uC0: k.hot, uC1: k.mid, uS: Math.random() * 9, uK: 0, uA: 1 }); r.position.copy(p); r.rotation.set(0, 0, Math.PI / 2 - 0.25); void c.play(0.38, u => { set(r, { uK: u }); r.scale.setScalar(1.7 * f * (0.6 + 0.4 * u)); r.visible = u < 1; });
  if (ground) { const g = c.S.ring.take({ uC0: k.hot, uC1: k.mid, uS: Math.random() * 9, uK: 0, uA: 0.9 }); g.position.set(p.x, 0.07, p.z); g.scale.setScalar(3 * f); void c.play(0.55, u => { set(g, { uK: u }); g.visible = u < 1; }); dust(c, p.x, p.z, 10 * f, 3 * f); }
  c.lamp(1, p, k.mid, 1.5 * Math.sqrt(f), 4.5 + 2.4 * f, 5); c.shake(0.09 * f); c.hold(0.045 * f);
}
/** 真氣護體 */
function aura(c: Arena, k: Kin, d: number, h = 3.1) { const a = c.S.aura.take({ uC0: k.hot, uC1: k.mid, uS: Math.random() * 9, uA: 0 }), H = c.hero.home; void c.play(d, u => { a.position.set(H.x + c.hero.dash, 0.02 + c.hero.lift, H.z); a.scale.set(0.82, h * (0.7 + 0.3 * E(Math.min(1, u * 4))), 0.82); set(a, { uA: smooth(0, 0.18, u) * smooth(1, 0.8, u) }); a.visible = u < 1; });
  const g = c.S.ring.take({ uC0: k.hot, uC1: k.mid, uK: 0, uA: 0.8 }); g.position.set(H.x, 0.06, H.z); g.scale.setScalar(2.4); void c.play(0.6, u => { set(g, { uK: u }); g.visible = u < 1; }); dust(c, H.x, H.z, 9, 2.4, 0.32); }
const glowRim = (c: Arena, k: Kin, v: number, d: number) => { const r = c.hero.rim.value, a = r.clone(), b = V(k.mid.r, k.mid.g, k.mid.b).multiplyScalar(v); return c.play(d, u => { r.lerpVectors(a, b, u); }); };
const close = (c: Arena, d = 0.7) => { const h = c.hero.home; c.cam(V(h.x + 4.6, 2, 6.2), V(h.x + 0.95, 1.55, 0), d); };

// ───── 一、降龍十八掌・亢龍有悔 ─────
async function dragon(c: Arena) {
  const h = c.hero, H = h.home, k = GOLD, D = c.dragon; close(c, 0.45); c.dim(0.7); aura(c, k, 2.2); void glowRim(c, k, 1.1, 0.5); void c.to(h, 'wind', 1, 0.5); void c.aim(0.75, 0.15, -0.65, 0.5); void c.to(h, 'lean', -0.1, 0.5); sfx.charge(1.3); gather(c, () => h.chest(), k, 1.4, 110);
  // 龍繞身盤旋兩圈，再直衝而出
  const p: THREE.Vector3[] = []; for (let i = 0; i <= 26; i++) { const u = i / 26, a = -2.2 + u * 12.2; p.push(V(H.x + Math.cos(a) * lerp(1.75, 1.6, u), lerp(0.1, 2.5, u), Math.sin(a) * lerp(1.75, 1.6, u))); }
  p.push(V(-2.9, 2.5, 0.9), V(-1.5, 1.9, 0.35), V(0.2, 1.45, -0.28), V(1.9, 1.35, 0.18), V(3.4, 1.4, 0), V(5.2, 1.9, -0.25), V(7.1, 3.2, -1.2), V(8, 5, -3), V(6.6, 6.7, -4.7), V(3.6, 7.8, -4.6), V(1, 8.8, -3), V(-1.5, 10.4, -3), V(-3, 12.5, -4)); D.route(p);
  let sHit = 0; { const q = V(); for (let s = D.len * 0.45; s < D.len; s += 0.1) if (D.point(s, q).x > 3.2) { sHit = s; break; } } const sGo = sHit - 6.4, trail = () => { c.P.emit({ n: 3, kind: K.glow, at: () => D.at.clone().add(ball(0.35)), vel: () => ball(0.6), life: [0.4, 0.9], size: [0.07, 0.17], end: 0.2, grav: -0.5, c0: k.hot, c1: k.mid }); c.P.emit({ n: 2, kind: K.spark, at: () => D.at.clone().add(ball(0.4)), vel: () => D.tip.clone().multiplyScalar(-rnd(1, 3)).add(ball(1)), life: [0.25, 0.5], size: [0.05, 0.1], stretch: 1.3, c0: k.hot, c1: k.mid }); };
  await c.wait(0.35); void c.wait(0.1).then(() => c.cam(V(-0.6, 3.1, 11.6), V(-2.1, 1.7, 0), 0.75));
  await c.play(1.55, u => { D.pose(lerp(0, sGo, E(u) * 0.35 + u * 0.65), c.t); trail(); c.lamp(0, D.at, k.mid, 1.7, 7, 4); });
  // 推掌
  sfx.roar(); sfx.whoosh(1.2); void c.aim(0, 0.12, 1, 0.09); void c.to(h, 'lean', 0.24, 0.1); void c.to(h, 'dash', 0.55, 0.12, out); c.rush(0.75, k.hot); c.flash(k.hot, 0.35); c.shake(0.08); dust(c, H.x, 0, 12, 3.4); c.cam(V(4.4, 2.5, 9.6), V(2.1, 1.7, 0), 0.32);
  const r = c.S.ring.take({ uC0: k.hot, uC1: k.mid, uK: 0, uA: 1 }); r.position.set(-2.6, 1.3, 0); r.rotation.z = Math.PI / 2; r.scale.setScalar(2); void c.play(0.4, u => { set(r, { uK: u }); r.visible = u < 1; });
  await c.play(0.34, u => { D.pose(lerp(sGo, sHit, u * u * 0.4 + u * 0.6), c.t); trail(); trail(); c.lamp(0, D.at, k.mid, 2.3, 8, 4); });
  sfx.boom(); c.flash(col(0xfff3cf, 1.4), 0.8); impact(c, V(3.35, 1.35, 0), k, 2.2); c.shake(0.3); c.hold(0.12); c.foes.forEach((f, i) => f.hit(i ? 1.5 : 2.3, i ? 3 : 5)); c.rush(0, k.hot); crack(c, 3.4, 0, 3.4, k.mid, 1.7); c.P.emit({ n: 26, kind: K.rock, at: () => V(3.4 + rnd(-1, 1), 0.1, rnd(-1, 1)), vel: () => V(rnd(-2, 5), rnd(3, 8), rnd(-4, 4)), grav: 15, life: [0.8, 1.3], size: [0.05, 0.16], end: 0.8, spin: 6, c0: DUST, c1: DUST2, glow: 0 });
  void c.wait(0.12).then(() => { for (const f of [c.foes[1], c.foes[2]]) impact(c, f.at(), k, 1.1, false); });
  // 龍騰空，化作金光
  c.cam(V(1.8, 2.2, 17), V(1.3, 4.1, -0.8), 0.9); void c.to(h, 'lean', 0, 0.7); void glowRim(c, k, 0, 1.2); void c.to(h, 'wind', 0.2, 1);
  await c.play(1.5, u => { const f = smooth(0.42, 1, u); D.pose(lerp(sHit, sHit + (D.len - sHit) * 0.96, out(u) * 0.55 + u * 0.45), c.t, f); trail(); c.lamp(0, D.at, k.mid, 1.4 * (1 - f), 8, 4); if (f > 0.02) { const q = V(); for (let i = 0; i < 3; i++) { D.point(Math.max(0, lerp(sHit, D.len, u) - Math.random() * D.size), q); c.P.emit({ n: 2, kind: K.glow, at: q.clone().add(ball(0.3)), vel: ball(0.5), grav: 0.7, life: [0.9, 1.7], size: [0.06, 0.16], end: 0.15, c0: k.hot, c1: k.mid }); } } }); D.hideAll(); c.dim(0, 2); await c.wait(0.25);
}
function crack(c: Arena, x: number, z: number, s: number, k: THREE.Color, heat = 1.4) { const m = c.S.crack.take({ uC0: k, uC1: k, uK: 0, uA: 1, uS: heat }); m.position.set(x, 0.045, z); m.scale.setScalar(s); m.rotation.y = Math.random() * 6; void c.play(0.16, u => set(m, { uK: u })); void c.play(3, u => { set(m, { uS: heat * (1 - smooth(0, 0.6, u)), uA: 1 - smooth(0.72, 1, u) }); m.visible = u < 1; }); }

// ───── 二、黯然銷魂掌・黯然銷魂 ─────
async function grief(c: Arena) {
  const h = c.hero, H = h.home, k = GRIEF, ink = col(0x120a34); close(c, 0.9); c.dim(0.86, 3); void c.to(h, 'wind', 0.8, 0.9); void c.to(h, 'lean', 0.13, 0.7); void glowRim(c, k, 1.3, 0.8); sfx.charge(1.6); [5, 3, 2].forEach((n, i) => void c.wait(i * 0.42).then(() => sfx.bell(n)));
  // 愁緒如墨，由四方湧來；身邊寂然落雨
  c.P.emit({ n: 60, kind: K.ink, at: () => V(H.x, 1, 0).add(ball(rnd(2, 3.6), 0.3)), mid: V(H.x, 1.2, 0), pull: 1, swirl: 2.2, life: [0.9, 1.5], over: 0.8, size: [0.4, 0.9], end: 0.3, stretch: 3, c0: ink, c1: k.deep, glow: 0 }); c.P.emit({ n: 110, kind: K.spark, at: () => V(rnd(-7, 7), rnd(5, 8), rnd(-5, 4)), vel: V(0.5, -9, 0), life: [0.7, 0.95], over: 2, size: [0.045, 0.07], end: 1, stretch: 1.3, c0: k.mid, c1: k.deep });
  gather(c, () => h.chest(), k, 1.6, 80, 2.8); void c.aim(0.5, -0.3, -0.75, 0.9); await c.wait(1.05);
  aura(c, k, 1.5, 2.7); void c.aim(0.35, 0.5, -0.7, 0.4);
  // 巨掌在身後凝成
  const palm = c.S.palm.take({ uC0: k.hot, uC1: k.mid, uA: 0, uK: 0.7, uS: 2 }), at = V(H.x - 1.1, 2.7, -0.2); palm.position.copy(at); palm.rotation.y = Math.PI / 2; c.cam(V(3.3, 2.3, 9.4), V(-1.8, 2, 0), 0.8);
  await c.play(0.75, u => { set(palm, { uA: 0.92 * E(u), uK: 0.62 * (1 - E(u)) }); palm.scale.setScalar(lerp(2.3, 1.75, E(u))); palm.position.y = at.y + Math.sin(u * 3.14) * 0.12; c.lamp(0, at, k.mid, 1.5 * u, 7, 4); });
  // 出掌：巨掌帶着殘影推出
  sfx.whoosh(1.3); void c.aim(0, 0.1, 1, 0.1); void c.to(h, 'lean', 0.27, 0.12); void c.to(h, 'dash', 0.6, 0.14, out); c.rush(0.6, k.mid); dust(c, H.x, 0, 10, 3); c.cam(V(-7.4, 3.5, 7.6), V(0.7, 1.55, -0.2), 0.36); let n = 0;
  await c.play(0.42, u => { const e = u * u * 0.7 + u * 0.3; palm.position.set(lerp(at.x, 2.35, e), lerp(at.y, 1.55, Math.min(1, u * 2)), -0.2 * (1 - u)); palm.scale.setScalar(lerp(1.75, 1.6, u)); c.lamp(0, palm.position, k.mid, 2, 7, 4); if (u * 5 > n) { n++; const g = c.S.palm.take({ uC0: k.mid, uC1: k.deep, uA: 0.34, uK: 0, uS: n }); g.position.copy(palm.position); g.rotation.y = Math.PI / 2; g.scale.copy(palm.scale); void c.play(0.4, q => { set(g, { uA: 0.34 * (1 - q), uK: q * 0.7 }); g.visible = q < 1; }); }
    c.P.emit({ n: 4, kind: K.ink, at: () => palm.position.clone().add(ball(1)), vel: V(-1, 0, 0), life: [0.4, 0.8], size: [0.5, 0.9], end: 0.4, stretch: 2, c0: k.deep, c1: ink, glow: 0 }); c.P.emit({ n: 4, kind: K.glow, at: () => palm.position.clone().add(ball(1.1)), vel: () => ball(0.8), life: [0.4, 0.9], size: [0.07, 0.16], end: 0.2, c0: k.hot, c1: k.mid }); });
  // 先向內塌陷，一瞬寂靜，再爆開
  c.rush(0, k.mid); const o = c.S.orb.take({ uC0: k.hot, uC1: col(0x05020f), uA: 1, uK: 0 }), q = V(3.35, 1.4, 0); o.position.copy(q); c.foes.forEach(f => f.hit(-0.35)); gather(c, () => q, k, 0.42, 120, 3.2); void c.play(0.34, u => { palm.position.x = lerp(2.35, 3.1, u); palm.scale.setScalar(1.6 * (1 - E(u) * 0.8)); set(palm, { uK: u * 0.5 }); palm.visible = u < 1; }); c.cam(V(-1.4, 2.4, 8.6), V(2.5, 1.5, 0), 0.4);
  await c.play(0.46, u => o.scale.setScalar(0.12 + 0.95 * E(u) * (1 - 0.72 * smooth(0.72, 1, u)))); o.visible = false;
  sfx.boom(); c.flash(col(0xcfd8ff, 1.3), 0.7); impact(c, q, k, 2.3); c.shake(0.26); c.hold(0.14); c.foes.forEach((f, i) => f.hit(i ? 1.6 : 2.2, i ? 2.4 : 3.6)); c.cam(V(1.8, 3.3, 12.8), V(1.4, 1.7, 0), 0.7);
  for (let i = 0; i < 3; i++) { const r = c.S.ring.take({ uC0: k.hot, uC1: k.mid, uK: 0, uA: 0.8, uS: i }); r.position.set(q.x, 0.08 + i * 0.7, 0); r.scale.setScalar(4.4 - i); void c.wait(i * 0.07).then(() => c.play(0.7, u => { set(r, { uK: u }); r.visible = u < 1; })); }
  c.P.emit({ n: 34, kind: K.ink, at: q, vel: () => ball(rnd(2, 6), 0.4), drag: 3, life: [0.6, 1.2], size: [0.6, 1.2], end: 1.4, stretch: 2, c0: k.deep, c1: ink, glow: 0 }); c.P.emit({ n: 80, kind: K.glow, at: () => q.clone().add(ball(rnd(0.5, 3.4), 0.8)), vel: () => V(rnd(-0.2, 0.2), rnd(0.2, 0.6), 0), grav: 0.8, life: [1.2, 2.3], size: [0.05, 0.13], end: 0.2, c0: k.hot, c1: k.mid });
  void glowRim(c, k, 0, 1.2); void c.to(h, 'lean', 0.05, 0.8); void c.to(h, 'wind', 0.15, 1.1); await c.wait(0.9); c.dim(0, 1.6); await c.wait(0.6);
}

// ───── 三、玄鐵劍法・重劍無鋒 ─────
async function iron(c: Arena) {
  const h = c.hero, H = h.home, k = IRON, spark = kin(0xfff2c8, 0xffa838, 0xc85a10); close(c, 0.5); c.dim(0.68, 6); void c.to(h, 'wind', 0.5, 0.3); await c.aim(0.35, 0.75, -0.5, 0.3);
  h.blade = 1; h.swing = -0.5; sfx.slash(); void glowRim(c, k, 0.8, 0.3); { const p = h.hand(); c.P.emit({ n: 1, kind: K.star, at: p.add(V(0, 1.1, 0)), life: [0.3, 0.32], size: [0.9, 1], c0: k.hot }); } gather(c, () => h.hand().add(V(0, 0.9, 0)), k, 0.6, 50, 1.6); await c.wait(0.48);
  c.cam(V(0.9, 3.1, 11.6), V(-0.4, 1.4, 0), 0.4);
  // 兩式橫斬，劍氣離劍而去
  for (const [i, s] of [[0, 1], [1, -1]] as const) {
    sfx.slash(); sfx.whoosh(0.8); const sp = h.spin; void c.aim(0.9 * s, 0.1, 0.5, 0.1); h.swing = 1.45; void c.to(h, 'dash', 0.5 + i * 0.5, 0.16, out); void c.play(0.24, u => { h.spin = sp + s * (E(u) * 6.283); }).then(() => { h.spin = sp; });
    const a = c.S.slash.take({ uC0: k.hot, uC1: k.mid, uA: 1, uK: 0, uS: i * 3 }); a.rotation.set(-Math.PI / 2 + s * 0.42, 0, -Math.PI / 2); const x0 = H.x + 0.7 + i * 0.4; a.position.set(x0, 1.15, 0); void c.play(0.5, u => { set(a, { uK: Math.min(0.62, u * 2.6) + smooth(0.6, 1, u) * 0.38 }); a.position.x = lerp(x0, 2.7, u < 0.2 ? 0 : (u - 0.2) / 0.8); a.scale.setScalar(1.7 + u * 0.7); c.lamp(0, a.position, k.mid, 1.3, 5, 6); if (u > 0.2 && u < 0.95) c.P.emit({ n: 3, kind: K.spark, at: () => a.position.clone().add(V(rnd(0.8, 1.8), rnd(-0.3, 0.3), rnd(-1.6, 1.6))), vel: V(-2, 0.4, 0), life: [0.2, 0.42], size: [0.05, 0.1], stretch: 1.4, c0: k.hot, c1: k.mid }); a.visible = u < 1; });
    await c.wait(0.4); c.foes[0].hit(0.8); impact(c, c.foes[0].at(1.1 + i * 0.3), k, 0.95); c.P.emit({ n: 18, kind: K.spark, at: c.foes[0].at(1.2), vel: () => ball(rnd(3, 7), 0.3), drag: 2.5, grav: 9, life: [0.3, 0.7], size: [0.04, 0.09], stretch: 1.4, c0: spark.hot, c1: spark.mid }); sfx.hit(); await c.wait(0.1);
  }
  // 躍起，重劍下劈
  void c.aim(0.12, 1, 0.05, 0.22); h.swing = 0; void c.play(0.3, u => { h.swing = -0.7 * E(u); }); void c.to(h, 'lean', -0.2, 0.25); void c.to(h, 'dash', 3.9, 0.5); c.cam(V(4.6, 1.5, 9), V(1.4, 2.4, 0), 0.4); c.rush(0.45, k.hot); sfx.charge(0.45); await c.play(0.42, u => { h.lift = 2.5 * out(u); }); gather(c, () => h.hand().add(V(-0.4, 1.4, 0)), k, 0.3, 60, 1.8); await c.wait(0.16);
  const a = c.S.slash.take({ uC0: k.hot, uC1: k.mid, uA: 1, uK: 0, uS: 8 }); a.scale.setScalar(3.1); void c.play(0.34, u => { a.position.set(H.x + h.dash + 0.2, 1.1 + h.lift * 0.6, 0.1); a.rotation.set(0, 0, -0.85); set(a, { uK: Math.min(0.75, u * 1.5) + smooth(0.6, 1, u) * 0.25 }); a.visible = u < 1; }); void c.to(h, 'lean', 0.35, 0.12); sfx.slash();
  await c.play(0.13, u => { h.lift = 2.5 * (1 - u * u); h.swing = lerp(-0.7, 1.75, u); h.aim.set(0.12, lerp(1, -0.1, u), lerp(0.05, 1, u)).normalize(); });
  const p = V(2.1, 0.25, 0); c.rush(0, k.hot); sfx.boom(); c.flash(col(0xeaf4ff, 1.3), 0.65); impact(c, p, k, 1.9); c.shake(0.34); c.hold(0.13); crack(c, 2.5, 0, 4.4, spark.mid, 1.9); c.foes.forEach((f, i) => f.hit(i ? 1.3 : 2, 5.2 - i * 0.4)); c.cam(V(2.6, 3.6, 12.2), V(1.6, 1.4, 0), 0.6);
  c.P.emit({ n: 64, kind: K.rock, at: () => V(2.4 + rnd(-1.6, 1.8), 0.1, rnd(-1.7, 1.7)), vel: () => V(rnd(-3, 4), rnd(3, 9.5), rnd(-4, 4)), grav: 16, life: [0.9, 1.5], size: [0.06, 0.22], end: 0.85, spin: 6, c0: col(0xb9b4a6), c1: col(0x8a857a), glow: 0 }); dust(c, 2.4, 0, 20, 6.5, 0.55);
  // 劍氣沿地裂開
  for (let i = 0; i < 4; i++) void c.wait(0.05 + i * 0.07).then(() => { const x = 3 + i * 0.95, b = c.S.beam.take({ uC0: k.hot, uC1: k.mid, uK: 1, uA: 1, uS: i, uTip: 1 }); b.position.set(x, 0, (i % 2 ? 0.25 : -0.25)); void c.play(0.4, u => { b.scale.set(0.42 * (1 - u), 3 * out(u), 0.42 * (1 - u)); set(b, { uA: 1 - u * u }); b.visible = u < 1; }); c.P.emit({ n: 14, kind: K.spark, at: V(x, 0.1, 0), vel: () => V(rnd(-1, 1.5), rnd(3, 8), rnd(-1.5, 1.5)), grav: 9, life: [0.3, 0.7], size: [0.05, 0.1], stretch: 1.4, c0: k.hot, c1: k.mid }); });
  await c.wait(0.85); void glowRim(c, k, 0, 0.5); c.dim(0, 2.4); void c.to(h, 'lean', 0, 0.4); void c.to(h, 'swing', 0, 0.4); void c.aim(0.35, 0.5, 0.4, 0.4); await c.wait(0.5); await c.play(0.5, u => { h.lift = Math.sin(u * 3.1416) * 1.3; h.dash = lerp(3.9, 0, E(u)); }); sfx.hit(0.3); dust(c, H.x, 0, 7, 1.8, 0.28); h.blade = 0; await c.wait(0.15);
}

// ───── 四、六脈神劍・六脈齊發 ─────
async function pulse(c: Arena) {
  const h = c.hero, w = PULSE[5]; close(c, 0.6); c.dim(0.72); void c.to(h, 'wind', 0.6, 0.4); void glowRim(c, PULSE[1], 0.9, 0.5); sfx.charge(0.9); void c.aim(0.55, 0.35, -0.2, 0.4); for (let i = 0; i < 6; i++) gather(c, () => h.hand(), PULSE[i], 0.9, 22, 1.7); await c.wait(0.8); void c.aim(0, 0.22, 1, 0.15); c.cam(V(-0.6, 3.1, 12), V(-0.1, 1.5, 0), 0.5); await c.wait(0.25);
  const Y = V(0, 1, 0), shoot = (i: number, to: THREE.Vector3, r: number, d: number, from = h.hand()) => {
    const k = PULSE[i], v = to.clone().sub(from), L = v.length(), dir = v.clone().normalize(), b = c.S.beam.take({ uC0: k.hot, uC1: k.mid, uA: 1, uK: 0, uS: i * 3, uTip: 0 }); b.position.copy(from); b.quaternion.setFromUnitVectors(Y, dir); const g = c.S.ring.take({ uC0: k.hot, uC1: k.mid, uK: 0, uA: 0.9, uS: i }); g.position.copy(from).addScaledVector(dir, 0.12); g.quaternion.copy(b.quaternion); g.scale.setScalar(0.75);
    void c.play(0.26, u => { set(g, { uK: u }); g.visible = u < 1; }); c.lamp(0, from, k.mid, 1.7, 5, 7); c.P.emit({ n: 1, kind: K.star, at: from, life: [0.14, 0.16], size: [0.55, 0.65], c0: k.hot }); c.P.emit({ n: 16, kind: K.spark, at: () => from.clone().addScaledVector(dir, Math.random() * L), vel: () => dir.clone().multiplyScalar(rnd(2, 6)).add(ball(0.8)), over: 0.12, delay: 0.04, life: [0.2, 0.5], size: [0.04, 0.085], stretch: 1.3, c0: k.hot, c1: k.mid });
    return c.play(d, u => { const t = smooth(0.55, 1, u); b.scale.set(r * (1 - t), L, r * (1 - t)); set(b, { uK: Math.min(1, u * 6), uA: 1 - t * 0.5 }); b.visible = u < 1; });
  };
  const seq = [0, 1, 2, 0, 1, 2];
  for (let i = 0; i < 6; i++) { const f = c.foes[seq[i]], t = f.at(rnd(0.9, 1.8)); sfx.zap(i); void c.aim(0, 0.2 + 0.1 * Math.sin(i * 2), 1 + 0.01 * i, 0.05); h.lean = 0.12; void c.to(h, 'lean', 0.02, 0.14); void shoot(i, t, 0.12, 0.3); await c.wait(0.045); f.hit(0.55); impact(c, t, PULSE[i], 0.6, false); sfx.hit(0.4); await c.wait(0.145 - i * 0.008); }
  // 六氣環列，同時射出
  c.dim(0.84, 5); c.cam(V(3.6, 2.6, 9.2), V(-0.4, 1.8, 0), 0.45); sfx.charge(0.55); const orbs = PULSE.map((_, i) => { const a = (i / 6) * 6.283; return (r: number, q: number) => V(h.home.x + 0.9, 1.75 + Math.sin(a + q) * r, Math.cos(a + q) * r); }); let n = 0;
  await c.play(0.7, u => { const t = c.t * 1; if (t - n > 0.012) { n = t; orbs.forEach((o, i) => c.P.emit({ n: 1, kind: K.glow, at: o(1.25 * out(u), u * 5), life: [0.14, 0.24], size: [0.42, 0.52], end: 0.3, c0: PULSE[i].mid.clone().multiplyScalar(1.5), c1: PULSE[i].mid })); } }); const from = orbs.map(o => o(1.25, 5)), to = c.foes[0].at(1.35);
  for (let i = 0; i < 6; i++) { sfx.zap(5 - i); void shoot(i, to.clone().add(V(0, Math.sin(i) * 0.12, Math.cos(i) * 0.12)), 0.2, 0.62, from[i]); } c.rush(0.4, PULSE[1].mid); void c.aim(0, 0.15, 1, 0.05); void c.to(h, 'lean', 0.2, 0.06); await c.wait(0.09); sfx.boom(); c.flash(col(0xffffff, 1), 0.4); impact(c, to, PULSE[1], 1.7); PULSE.forEach(k => c.P.emit({ n: 26, kind: K.spark, at: to, vel: () => ball(rnd(4, 12), 0.35), drag: 3, grav: 4, life: [0.35, 0.9], size: [0.05, 0.12], stretch: 1.5, c0: k.hot, c1: k.mid })); c.shake(0.24); c.hold(0.1); c.foes.forEach((f, i) => f.hit(i ? 1.1 : 2.1, i ? 1.5 : 3.6));
  await c.wait(0.4); c.rush(0, w.hot); c.cam(V(1.6, 3.5, 12.6), V(0.8, 1.5, 0), 0.7); void glowRim(c, w, 0, 0.6); void c.to(h, 'lean', 0, 0.5); void c.to(h, 'wind', 0.1, 0.7); c.dim(0, 2); await c.wait(0.75);
}

// ───── 五、落英神劍掌・落英繽紛 ─────
async function petals(c: Arena) {
  const h = c.hero, H = h.home, k = PINK, pal = [col(0xffb3cd), col(0xff86b0), col(0xfff0f4)], fly = (n: number, o: Partial<Parameters<Arena['P']['emit']>[0]> & Pick<Parameters<Arena['P']['emit']>[0], 'at'>) => pal.forEach(p => c.P.emit({ n: n / 3, kind: K.petal, life: [1, 1.6], size: [0.09, 0.17], end: 0.9, spin: 5, glow: 0, c0: p, c1: p, ...o }));
  close(c, 0.8); c.dim(0.6); void c.to(h, 'wind', 0.7, 0.6); void glowRim(c, k, 0.8, 0.6); sfx.charge(1.3); [4, 5, 7].forEach((n, i) => void c.wait(i * 0.2).then(() => sfx.bell(n)));
  // 落英繞身
  const m = V(H.x, 0, 0); fly(240, { at: () => { const a = Math.random() * 6.28, r = rnd(1.1, 2.1); return V(H.x + Math.cos(a) * r, rnd(0.1, 2.6), Math.sin(a) * r); }, mid: m, swirl: 4.6, vel: V(0, 0.35, 0), over: 0.6, life: [1.2, 1.9] }); void c.aim(0.8, 0.5, 0.2, 0.5); void c.play(1.1, u => { h.spin = -6.283 * E(u); }).then(() => { h.spin = 0; }); c.cam(V(2.6, 2.8, 10.6), V(-0.8, 1.5, 0), 1.2); await c.wait(1.15);
  // 花流湧向木樁
  sfx.whoosh(1.1); void c.aim(0, 0.2, 1, 0.12); void c.to(h, 'lean', 0.22, 0.12); void c.to(h, 'dash', 0.5, 0.15, out); fly(270, { at: () => V(H.x + 0.6, 1.3, 0).add(ball(0.7)), vel: () => V(rnd(8.5, 12), rnd(-0.4, 1.5), rnd(-2.4, 2.4)), drag: 0.8, over: 0.55, life: [0.7, 1] });
  c.P.emit({ n: 50, kind: K.spark, at: () => V(H.x + 0.8, 1.3, 0).add(ball(0.6)), vel: () => V(rnd(9, 14), rnd(-0.4, 0.8), rnd(-1.5, 1.5)), over: 0.5, life: [0.35, 0.6], size: [0.05, 0.1], stretch: 1.4, c0: k.hot, c1: k.mid }); c.cam(V(4.2, 2.7, 9.4), V(2.2, 1.5, 0), 0.6); await c.wait(0.42);
  // 掌影連環
  const T = V(4.1, 0, 0); fly(260, { at: () => { const a = Math.random() * 6.28, r = rnd(1.3, 3.1); return V(T.x + Math.cos(a) * r, rnd(0, 3.2), Math.sin(a) * r); }, mid: T, swirl: 5.4, vel: V(0, 0.5, 0), over: 0.9, life: [0.8, 1.3] });
  for (let i = 0; i < 9; i++) { const f = c.foes[i % 3], q = f.at(rnd(0.9, 1.8)).add(V(-0.3, 0, rnd(-0.3, 0.3))), g = c.S.palm.take({ uC0: k.hot, uC1: k.mid, uA: 0.9, uK: 0, uS: i }); g.rotation.set(0, Math.PI / 2, 0); g.rotateZ(rnd(-0.6, 0.6)); void c.play(0.34, u => { g.position.set(q.x - 1.1 * (1 - out(Math.min(1, u * 2.6))), q.y, q.z); g.scale.setScalar(0.34 + 0.2 * out(u)); set(g, { uK: smooth(0.4, 1, u) * 0.85 }); g.visible = u < 1; });
    void c.wait(0.09).then(() => { f.hit(0.5); impact(c, q, k, 0.55, false); sfx.hit(0.45); fly(12, { at: q, vel: () => ball(rnd(1.5, 4), 0.4), drag: 2, grav: 1.6, life: [0.7, 1.2] }); }); await c.wait(0.115 - i * 0.004); }
  await c.wait(0.12); sfx.boom(); const q = V(4, 1.3, 0); c.flash(col(0xffe6ee, 1.2), 0.55); impact(c, q, k, 1.9); c.shake(0.2); c.hold(0.1); c.foes.forEach((f, i) => f.hit(1.5 - i * 0.1, 3.4)); fly(420, { at: () => q.clone().add(ball(0.6)), vel: () => ball(rnd(3, 9), 0.55), drag: 2.3, grav: 0.9, life: [1.4, 2.6], size: [0.1, 0.19] }); c.cam(V(1.8, 3.6, 13), V(1.2, 1.7, 0), 0.8);
  void glowRim(c, k, 0, 0.9); void c.to(h, 'lean', 0, 0.6); void c.to(h, 'wind', 0.2, 0.9); await c.wait(0.75); c.dim(0, 2); await c.wait(0.8);
}

export interface Move { style: string; name: string; seal: string; css: string; note: string; run: (c: Arena) => Promise<void> }
export const MOVES: Move[] = [
  { style: '降龍十八掌', name: '亢龍有悔', seal: '龍', css: '#d98a12', note: '金龍盤身直衝', run: dragon }, { style: '黯然銷魂掌', name: '黯然銷魂', seal: '黯', css: '#6a4fd0', note: '巨掌塌陷爆發', run: grief }, { style: '玄鐵劍法', name: '重劍無鋒', seal: '鐵', css: '#4d7ca8', note: '劍氣與地裂', run: iron },
  { style: '六脈神劍', name: '六脈齊發', seal: '脈', css: '#1f9a8c', note: '六色劍氣連射', run: pulse }, { style: '落英神劍掌', name: '落英繽紛', seal: '英', css: '#d4527f', note: '落花與掌影', run: petals },
];
