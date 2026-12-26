import * as THREE from 'three';
import { Kit } from './kit';
import { BRIDGES, STAIRS, isLand, roadDist } from './layout';
import './palette';
import { MT } from './surface';
import { C, V3, lerp, mul, rng } from './util';
import { GOLD, RED, SAND, STONE, TILE, TILE_G, TILE_J, WHITE, WOOD, WOOD_D, boat, bridge, doorAt, gateBlock, hall, house, lantern, paifang, rail, wall, windowAt } from './arch';
import { bamboo, bush, cactus, cherry, cloudPine, pine, stones, tree } from './nature';

const S45 = Math.PI / 4;
const occ: [number, number, number][] = [];
const block = (x: number, z: number, r: number) => { occ.push([x, z, r]); };
const free = (x: number, z: number, r: number) => isLand(x, z) && Math.abs(x) < 31.4 && Math.abs(z) < 22.4 && Math.abs(x) + Math.abs(z) < 51.5 && roadDist(x, z) > r + 0.95 && occ.every(o => (o[0] - x) ** 2 + (o[1] - z) ** 2 > (o[2] + r) ** 2);

/** 按路線資料砌石階，梯頂加一塊平台石接住岩台 */
function flight(k: Kit, key: string, c: number) {
  const { a, b, w } = STAIRS[key], L = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L;
  k.stairs(a, [b[0], b[1] - 0.02, b[2]], w, c, { base: -0.1 });
  k.using(MT.stone, () => k.box(w + 0.1, 0.7, 1, b[0] + ux * 0.48, b[1] - 0.71, b[2] + uz * 0.48, mul(C(c), 1.1), { ry: Math.atan2(ux, uz), bev: 0.03 }));
}
/** 岩台：中央主岩加一圈矮岩，頂部平整 */
function mesa(k: Kit, x: number, z: number, r: number, h: number, c: number, top: number, n: number, skip: (a: number) => boolean = () => false) {
  const R = k.rand; block(x, z, r * 1.12);
  k.rock(x, -0.1, z, r * 1.04, h + 0.1, c, { n: 11, top, chamfer: 0.94, taper: 0.93, tint: 0.22 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + R() * 0.25; if (skip(a)) continue;
    const q = r * (0.84 + R() * 0.12), hh = h * (0.34 + R() * 0.56);
    k.rock(x + Math.cos(a) * q, -0.1, z + Math.sin(a) * q, r * (0.2 + R() * 0.13), hh, mul(C(c), 0.9 + R() * 0.22), { n: 6 + Math.floor(R() * 3), chamfer: 0.76, top: hh > h * 0.7 ? mul(C(c), 1.22) : undefined });
  }
}

function desert(k: Kit) {
  const R = k.rand, red = 0xb5663f;
  // 白駝山莊
  mesa(k, -26.4, -16.5, 4.5, 4.2, red, 0xe5b062, 20, a => a > 0.45 && a < 1.15);
  k.rock(-23.9, -0.1, -14.1, 1.7, 4.36, red, { n: 9, chamfer: 0.94, taper: 0.95, top: 0xe5b062 });
  flight(k, 'baituo', 0xe0b679);
  k.at(-26.8, 4.18, -17, S45, 1, () => {
    const H = 1.95, c = SAND, w = 1.15;
    k.box(4.4, 0.06, 4.4, 0, 0, 0, 0xd9a45c);
    wall(k, [-H, 0, -H], [H, 0, -H], w, 0.36, c, { cren: 0.42 }); wall(k, [-H, 0, H], [-0.6, 0, H], w, 0.36, c, { cren: 0.42 }); wall(k, [0.6, 0, H], [H, 0, H], w, 0.36, c, { cren: 0.42 });
    wall(k, [-H, 0, -H], [-H, 0, H], w, 0.36, c, { cren: 0.42 }); wall(k, [H, 0, -H], [H, 0, H], w, 0.36, c, { cren: 0.42 });
    k.at(0, 0, H, 0, 1, () => { gateBlock(k, 1.5, 1.55, 0.6, c, 0.66, 0.95); wall(k, [-0.78, 1.5, 0], [0.78, 1.5, 0], 0.12, 0.62, c, { cren: 0.4, line: false }); });
    const tower = (x: number, z: number, s: number, h: number) => k.at(x, 0, z, 0, 1, () => {
      k.box(s, h, s, 0, 0, 0, c, { grad: 0.28, bev: 0.05 }); k.box(s + 0.2, 0.16, s + 0.2, 0, h - 0.14, 0, mul(C(c), 0.84), { bev: 0.03 });
      for (const q of [-1, 1]) { for (const p of [-1, 0, 1]) { k.box(0.2, 0.26, 0.13, p * s * 0.42, h, q * (s / 2 + 0.02), c, { bev: 0.02 }); k.box(0.13, 0.26, 0.2, q * (s / 2 + 0.02), h, p * s * 0.42, c, { bev: 0.02 }); } for (let i = 0; i < Math.floor(h / 0.8); i++) { k.box(0.13, 0.28, 0.04, 0, 0.5 + i * 0.8, q * s / 2, 0x5b331b); k.box(0.04, 0.28, 0.13, q * s / 2, 0.5 + i * 0.8, 0, 0x5b331b); } }
    });
    tower(-H, -H, 0.84, 1.75); tower(H, -H, 0.84, 1.75); tower(-H, H, 0.84, 1.75); tower(H, H, 0.84, 1.75); tower(-0.55, -0.75, 1.5, 3.2); tower(0.85, -1.05, 0.95, 2.3);
    k.box(1.3, 0.8, 1, 0.9, 0, 0.3, 0xd79a50, { grad: 0.2 }); k.at(0.9, 0.8, 0.3, 0, 1, () => { k.geom(new THREE.SphereGeometry(0.42, 14, 8, 0, 6.3, 0, 1.57), {}, C(0x2f8f8a)); k.cyl(0.02, 0.01, 0.34, 0, 0.4, 0, GOLD, 5); });
    windowAt(k, 0.9, 0.24, 0.82, 0.34, 0.36, WOOD_D);
    for (const [x, z] of [[-1.2, 0.8], [-1.3, 0.2]]) k.at(x, 0, z, R(), 1, () => { k.box(0.6, 0.04, 0.5, 0, 0.5, 0, 0xb63a2a); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.03, 0.5, 0.03, a * 0.27, 0, b * 0.22, WOOD_D); });
  });
  // 紅岩峽谷
  const rd = 0xa9553a;
  for (const [x, z, r, h] of [[-13.9, -19.3, 3, 4], [-10, -18.4, 2.6, 3.3], [-17.6, -19.6, 1.9, 2.5], [-7.6, -19.6, 1.8, 2.2], [-15.8, -16.6, 1.5, 1.9], [-9.1, -15.4, 1.4, 1.7]]) { k.rock(x, -0.1, z, r, h, rd, { n: 9, chamfer: 0.86, top: 0xcc8455, taper: 0.94 }); block(x, z, r); for (let i = 0; i < 5; i++) { const a = R() * 6.28; k.rock(x + Math.cos(a) * r * 0.95, -0.1, z + Math.sin(a) * r * 0.9, r * (0.24 + R() * 0.16), h * (0.25 + R() * 0.45), mul(C(rd), 0.9 + R() * 0.3), { n: 6 }); } }
  for (const [x, z, r, h] of [[-15.4, -13.6, 0.9, 1.5], [-14.9, -11.6, 0.8, 1], [-14.4, -10, 0.6, 0.7], [-9.7, -13.2, 0.8, 1.2], [-9.9, -11.3, 0.7, 0.8], [-9.3, -10.2, 0.5, 0.5], [-13.6, -8.8, 0.4, 0.4]]) { k.rock(x, -0.1, z, r, h, rd, { n: 7 }); k.rock(x + 0.6, -0.1, z + 0.5, r * 0.55, h * 0.5, 0xcc6238, { n: 6 }); block(x, z, r * 1.1); }
  for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; k.rock(-12.3 + Math.cos(a) * 1.75, -1.3, -11.3 + Math.sin(a) * 3.05, 0.42 + R() * 0.3, 0.7 + R() * 0.5, 0x8f3018, { n: 6, dark: 0.4 }); }
  block(-12.3, -11.3, 3);
  // 山腳零石、仙人掌、駱駝商隊
  for (const [x, z, r, h] of [[-30.2, -10.6, 1.2, 2.4], [-29, -9.6, 0.8, 1.3], [-30.6, -8.4, 0.7, 0.9], [-28, -10.8, 0.6, 0.7]]) { k.rock(x, -0.1, z, r, h, red, { n: 7 }); block(x, z, r); }
  for (const [x, z, s] of [[-21.4, -8.1, 1], [-17.4, -11.4, 1.1], [-26, -8.2, 0.9], [-30.6, -5.6, 1], [-15.6, 1.6, 0.9], [-16.6, 5.2, 1]]) { if (roadDist(x, z) > 0.8) { cactus(k, x, z, s); stones(k, x + 0.6, 0, z + 0.3, 0.7, 0xc98a52); } }
  for (const [x, z] of [[-27.4, -8.9], [-17.2, -5.4], [-22.2, -8.7]]) { if (roadDist(x, z) > 1) cloudPine(k, x, 0, z, 0.9); }
  // 大漠帳篷
  for (const [x, z, r] of [[-27.4, 0.4, 0.85], [-26.2, 1.9, 0.62]]) k.at(x, 0.35, z, R(), 1, () => {
    k.cyl(r, r * 0.94, r * 0.72, 0, 0, 0, 0xf0e4c8, 14, { grad: 0.2 }); k.cyl(r * 1.08, r * 0.14, r * 0.62, 0, r * 0.7, 0, 0xf7eed8, 14); k.cyl(r * 0.97, r * 0.97, 0.07, 0, r * 0.62, 0, 0xc0392b, 14); k.cyl(0.02, 0.02, 0.5, 0, r * 1.2, 0, WOOD_D, 5); doorAt(k, 0, 0.02, r * 0.93, 0.34, r * 0.58, 0xb63a2a, 0x7a3f1d);
  });
  for (const [x, z, a] of [[-21.6, -2.4, 0.5], [-20.5, -1.5, 0.8]]) camel(k, x, z, a);
}
function camel(k: Kit, x: number, z: number, ry: number) {
  const y = 0.2; k.at(x, y, z, ry, 0.75, () => {
    const c = 0xb98046; for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl(0.05, 0.07, 0.6, a * 0.3, 0, b * 0.13, c, 6, { grad: 0.3 });
    k.ball(0.3, 0, 0.76, 0, c, { sx: 1.6, sy: 0.85, sz: 0.8, d: 2, flat: false }); k.ball(0.16, -0.18, 1.02, 0, 0xa56f3a, { d: 1, flat: false }); k.ball(0.16, 0.18, 1.02, 0, 0xa56f3a, { d: 1, flat: false }); k.box(0.2, 0.06, 0.52, 0, 0.98, 0, RED);
    k.geom(new THREE.CylinderGeometry(0.07, 0.1, 0.6, 7).translate(0, 0.3, 0), { x: 0.4, y: 0.72, rz: -0.55 }, C(c)); k.ball(0.12, 0.76, 1.26, 0, c, { sx: 1.5, d: 1, flat: false });
  });
}

function snow(k: Kit) {
  const R = k.rand, g = 0x7b8698, g2 = 0x5b6577;
  const pk: [number, number, number, number][] = [[0.8, -18.2, 4.8, 9.6], [-3.9, -18.9, 3.4, 6], [5.6, -21, 2.6, 6.6], [10, -19.2, 3.5, 6.4], [14.2, -20, 2.9, 5.4], [-1.6, -14.7, 2.2, 3.8], [2.3, -15, 1.7, 3], [10.4, -15.8, 1.9, 3.4], [13.6, -16.9, 1.8, 3.1], [-5.9, -16, 1.6, 2.6], [17.4, -20.6, 1.7, 2.6]];
  for (const [x, z, r, h] of pk) { k.peak(x, z, r, h, { c: g, c2: g2, snow: h > 5 ? 0.46 : 0.5, n: 16 }); block(x, z, r * 0.95); }
  // 靈鷲宮
  k.rock(6.2, -0.1, -17.7, 2.25, 2.72, 0x747e8f, { n: 10, top: 0xf4f8fd, chamfer: 0.94, taper: 0.95 }); block(6.2, -17.6, 2.4);
  for (const [x, z, r, h] of [[4.3, -16.2, 0.8, 1.7], [8, -15.9, 0.8, 1.4], [8.3, -17.3, 0.8, 2]]) k.rock(x, -0.1, z, r, h, 0x808a9b, { n: 7, top: 0xf4f8fd });
  flight(k, 'lingjiu', 0xc8cdd6);
  hall(k, 6.2, -18.5, 0, { w: 1.8, d: 1.1, h: 0.72, tiers: 2, kind: 'xie', roof: 0x5b7490, rh: 0.72, wall: 0xc8552d, plinth: 0.16 }, 2.6);
  lantern(k, 5.1, 2.6, -17, 0.8); cloudPine(k, 7.6, 2.6, -17.2, 0.8, true);
  // 雪村
  house(k, 13.7, -14.5, 0.2, { w: 1.4, d: 1, h: 0.62, wall: WOOD, roof: 0x55606e }); house(k, 11.95, -13.7, -0.15, { w: 1.2, d: 0.9, h: 0.6, wall: 0xa85f2a, roof: 0x55606e, chim: true }); block(13.8, -13.9, 1.1); block(11.6, -13.7, 1);
  for (let i = 0, n = 0; i < 700 && n < 54; i++) { const x = lerp(3, 19.5, R()), z = lerp(-22.3, -9.7, R()); if (free(x, z, 0.4)) { pine(k, x, 0, z, 0.7 + R() * 0.5, true); block(x, z, 0.4); n++; } }
  for (let i = 0, n = 0; i < 400 && n < 34; i++) { const x = lerp(-7.6, 3, R()), z = lerp(-22.3, -11, R()); if (free(x, z, 0.35)) { pine(k, x, 0, z, 0.7 + R() * 0.6, x > 1 && R() > 0.4); block(x, z, 0.42); n++; } }
  for (let i = 0, n = 0; i < 90 && n < 12; i++) { const x = lerp(6, 19, R()), z = lerp(-14, -10, R()); if (free(x, z, 0.3)) { k.rock(x, -0.05, z, 0.25 + R() * 0.2, 0.2 + R() * 0.3, 0x8c96a6, { n: 6, top: 0xf7fafd }); block(x, z, 0.5); n++; } }
}

function guangming(k: Kit) {
  const R = k.rand, g = 0x7d7f86;
  mesa(k, 25.6, -17.2, 4.3, 4.94, g, 0x86a551, 22, a => a > 1.3 && a < 2.4);
  k.rock(25.2, -0.1, -14.4, 1.85, 5.12, g, { n: 9, top: 0xc9c3b2, chamfer: 0.95, taper: 0.96 });
  flight(k, 'gmd', 0xbdb7aa);
  for (const [x, z, r, h] of [[21.3, -14, 1, 2.4], [22.4, -14.6, 1, 3.6], [22.6, -11.9, 0.7, 1.2], [24, -11.9, 0.9, 2], [25.6, -12.3, 1, 2.8], [27.2, -12.9, 1, 2.2]]) { k.rock(x, -0.1, z, r, h, mul(C(g), 0.92 + R() * 0.2), { n: 7 }); block(x, z, r); }
  k.at(25.9, 4.9, -17.9, 0, 1, () => {
    const c = 0xa9a69d, w = 0.7;
    wall(k, [-2.7, 0, -2], [2.7, 0, -2], w, 0.3, c, { cren: 0.4 }); wall(k, [-2.7, 0, -2], [-2.7, 0, 2.3], w, 0.3, c, { cren: 0.4 }); wall(k, [2.7, 0, -2], [2.7, 0, 2.3], w, 0.3, c, { cren: 0.4 });
    wall(k, [-2.7, 0, 2.3], [-1.85, 0, 2.3], w, 0.3, c, { cren: 0.4 }); wall(k, [-0.5, 0, 2.3], [2.7, 0, 2.3], w, 0.3, c, { cren: 0.4 });
    k.box(5.2, 0.05, 4.2, 0, 0, 0.1, 0xc4bdac);
    hall(k, 1.05, -0.35, 0, { w: 1.7, d: 1.6, h: 0.78, tiers: 4, roof: 0x3f5a5a, rh: 0.9, shrink: 0.78, plinth: 0.24, rail: RED });
    hall(k, -1.5, -0.85, 0, { w: 0.8, d: 0.8, h: 0.7, tiers: 1, roof: 0x3f5a5a, rh: 0.6, plinth: 0.16 });
    // 聖火
    k.cyl(0.3, 0.2, 0.2, -1.2, 0, 0.9, STONE, 8); k.cyl(0.12, 0.28, 0.34, -1.2, 0.2, 0.9, 0x4a4640, 8); k.ball(0.2, -1.2, 0.66, 0.9, 0xff8a1e, { sy: 1.5, d: 1, flat: false }); k.ball(0.11, -1.2, 0.72, 0.94, 0xffe07a, { sy: 1.6, d: 1, flat: false });
  });
  paifang(k, 25, 4.94, -15.4, 0, 1.1, 1.1, 0x3f5a5a);
  for (const [x, z, h] of [[23.2, -15.2, 4.9], [27.8, -15, 4.9], [21.6, -10.7, 0], [29.6, -13.4, 0], [30.6, -12.2, 0]]) cloudPine(k, x, h, z, 0.95);
  for (let i = 0, n = 0; i < 260 && n < 26; i++) { const x = lerp(19.6, 31.2, R()), z = lerp(-22.2, -10.6, R()); if (free(x, z, 0.4)) { R() > 0.45 ? tree(k, x, 0, z, 0.8 + R() * 0.5, 0x5f9f3a) : pine(k, x, 0, z, 0.8 + R() * 0.5); block(x, z, 0.5); n++; } }
}

function city(k: Kit) {
  const R = k.rand; block(-4.75, -3.7, 5.2);
  k.at(-4.75, 0, -3.7, S45, 1, () => {
    const H = 3.55, c = 0x9a978f, w = 1.25, t = 0.55;
    k.box(7.4, 0.08, 7.4, 0, 0, 0, 0xc9c1ad);
    for (let i = -8; i <= 8; i++) { k.box(7, 0.012, 0.03, 0, 0.08, i * 0.42, 0xa79f8b); k.box(0.03, 0.012, 7, i * 0.42, 0.08, 0, 0xa79f8b); }
    k.box(1.1, 0.03, 6.6, 0, 0.08, 0.2, 0xddd5c0);
    wall(k, [-H, 0, -H], [H, 0, -H], w, t, c); wall(k, [-H, 0, -H], [-H, 0, H], w, t, c); wall(k, [H, 0, -H], [H, 0, H], w, t, c); wall(k, [-H, 0, H], [-1, 0, H], w, t, c); wall(k, [1, 0, H], [H, 0, H], w, t, c);
    // 城門樓
    k.at(0, 0, H + 0.05, 0, 1, () => {
      gateBlock(k, 2.3, 1.6, 1, c, 0.85, 1.1); wall(k, [-1.2, 1.55, 0], [1.2, 1.55, 0], 0.1, 1.05, c, { cren: 0.42, line: false });
      hall(k, 0, -0.02, 0, { w: 1.5, d: 0.62, h: 0.56, tiers: 2, kind: 'xie', roof: TILE, rh: 0.6, plinth: 0.08 }, 1.66);
      k.box(0.62, 0.22, 0.05, 0, 1.22, 0.54, 0x1f2a44); k.box(0.5, 0.12, 0.06, 0, 1.27, 0.545, GOLD);
      for (const s of [-1, 1]) { k.box(0.4, 0.95, 0.05, s * 0.36, 0, 0.36, 0x7d1f14, { ry: s * 0.9 }); lantern(k, s * 0.95 - 0.12, 0, 0.8, 0.8); }
    });
    for (const [x, z] of [[-H, -H], [H, -H], [-H, H], [H, H]]) { k.box(1, 1.5, 1, x, 0, z, c, { grad: 0.3, bev: 0.05 }); k.box(1.14, 0.1, 1.14, x, 1.45, z, 0x85827a, { bev: 0.02 }); hall(k, x, z, 0, { w: 0.62, d: 0.62, h: 0.5, roof: TILE, rh: 0.5, plinth: 0.05, bays: 2 }, 1.52); }
    hall(k, 0, -1.75, 0, { w: 1.6, d: 1.15, h: 0.76, tiers: 2, kind: 'xie', roof: 0x74809a, rh: 0.78, plinth: 0.36, shrink: 0.76 }, 0.08);
    hall(k, -2.35, -2.35, 0, { w: 0.8, d: 0.8, h: 0.7, tiers: 3, roof: TILE, rh: 0.62, plinth: 0.16, shrink: 0.82, bays: 2 }, 0.08);
    hall(k, 2.32, -1.9, -1.57, { w: 1.5, d: 0.74, h: 0.66, kind: 'xie', roof: TILE, rh: 0.56, plinth: 0.14 }, 0.08);
    hall(k, 0, 0.75, 0, { w: 0.72, d: 0.72, h: 0.6, roof: TILE_G, rh: 0.5, plinth: 0.2, bays: 2 }, 0.08);
    house(k, -2.4, 0, 1.57, { w: 1.4, d: 0.85, h: 0.56, wall: WOOD, roof: TILE }, 0.08); house(k, -2.4, 1.75, 1.57, { w: 1.3, d: 0.85, h: 0.56, wall: 0xc4763a, roof: TILE, chim: true }, 0.08); house(k, 2.4, 0.3, -1.57, { w: 1.4, d: 0.85, h: 0.56, wall: 0xc4763a, roof: TILE }, 0.08); house(k, 2.35, 2.05, -1.57, { w: 1.2, d: 0.8, h: 0.56, wall: WOOD, roof: TILE }, 0.08);
    for (const [x, z] of [[-1.3, -0.4], [1.3, -0.4], [-1.25, 2.3], [1.2, 1.4]]) tree(k, x, 0.08, z, 0.75, 0x4c8f3b);
    // 市集攤檔
    for (const [x, z, cl] of [[-1.1, 1.1, RED], [1.05, 2.5, 0x2c7a86], [-1.1, 3, 0xe0ab3f]]) { k.box(0.5, 0.2, 0.34, x, 0.08, z, WOOD); k.box(0.62, 0.04, 0.5, x, 0.62, z, cl, { bev: 0.01 }); for (const a of [-1, 1]) k.box(0.03, 0.5, 0.03, x + a * 0.26, 0.1, z - 0.18, WOOD_D); for (let i = 0; i < 4; i++) k.ball(0.055, x - 0.17 + i * 0.11, 0.32, z, [0xe8602c, 0x7db03c, 0xf2c14e, 0xc43d3d][i], { d: 0 }); }
  });
  void R;
}

/** 木屋院落 */
function hamlet(k: Kit, x: number, z: number, ry: number, big = false) {
  block(x, z, big ? 2.4 : 2);
  k.at(x, 0, z, ry, 1, () => {
    const c = [WOOD, 0xc47a38, 0xa9602b];
    house(k, 0, -1.05, 0, { w: 1.5, d: 0.95, h: 0.68, wall: c[0], roof: 0x6b5a44, chim: true }); house(k, -1.37, 0.35, 1.57, { w: 1.25, d: 0.82, h: 0.58, wall: c[1], roof: 0x6b5a44 }); house(k, 1.37, 0.3, -1.57, { w: 1.25, d: 0.82, h: 0.58, wall: c[2], roof: 0x6b5a44 });
    for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) k.box(0.05, 0.3, 0.05, s * (0.5 + i * 0.3), 0, 1.35, WOOD_D); k.box(1, 0.04, 0.04, s * 0.95, 0.2, 1.35, WOOD); k.box(1, 0.04, 0.04, s * 0.95, 0.1, 1.35, WOOD); }
    k.cyl(0.2, 0.2, 0.2, 0.25, 0, 0.35, STONE, 10, { flat: true }); k.cyl(0.14, 0.14, 0.01, 0.25, 0.2, 0.35, 0x23475a, 10); for (const s of [-1, 1]) k.box(0.04, 0.5, 0.04, 0.25 + s * 0.22, 0, 0.35, WOOD_D); k.box(0.56, 0.05, 0.05, 0.25, 0.48, 0.35, WOOD_D);
    for (const [a, b] of [[-0.45, 0.85], [-0.62, 0.72], [-0.5, 0.66]]) { k.cyl(0.08, 0.09, 0.2, a, 0, b, 0x8a5a30, 8); k.cyl(0.095, 0.095, 0.02, a, 0.09, b, 0x3d3a36, 8); }
    k.cyl(0.03, 0.03, 0.9, 0.62, 0, 1.2, WOOD_D, 5); k.box(0.03, 0.42, 0.26, 0.62, 0.42, 1.36, RED);
  });
}

function shaolin(k: Kit) {
  const R = k.rand, g = 0x9a8d78;
  mesa(k, 10.2, 0.1, 3.5, 2.96, g, 0x86a548, 17, a => a > 1.7 && a < 3);
  k.rock(8.3, -0.1, 2.4, 1.7, 3.12, g, { n: 9, top: 0xcfc7b3, chamfer: 0.95, taper: 0.96 });
  flight(k, 'shaolin', 0xc3bdae);
  hall(k, 10.5, -0.35, -S45, { w: 3, d: 2, h: 1.02, tiers: 2, kind: 'xie', roof: 0x6f7a48, wall: 0xb03a22, rh: 1.15, plinth: 0.42, shrink: 0.78 }, 2.9);
  for (const [x, z] of [[8.6, 0.9], [10.3, 2.6]]) { k.at(x, 2.92, z, -S45, 1, () => { k.box(0.3, 0.22, 0.3, 0, 0, 0, STONE, { bev: 0.04 }); k.ball(0.13, 0, 0.32, 0, 0xcac4b4, { d: 1 }); k.ball(0.1, 0, 0.5, 0.05, 0xcac4b4, { d: 1 }); }); }
  k.at(9.1, 2.94, 1.55, 0, 1, () => { k.cyl(0.16, 0.24, 0.26, 0, 0.08, 0, 0x55503f, 10); for (const a of [0, 2.1, 4.2]) k.cyl(0.03, 0.03, 0.12, Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15, 0x55503f, 5); for (const a of [-0.06, 0, 0.06]) k.cyl(0.01, 0.01, 0.24, a, 0.3, 0, RED, 4); });
  // 塔林
  for (const [x, z, s] of [[13.3, 4, 1], [14.6, 2.8, 0.8], [14.9, 1.1, 0.9], [12.1, 4.7, 0.75]]) { k.at(x, 0, z, R(), s, () => { k.box(0.6, 0.18, 0.6, 0, 0, 0, STONE, { bev: 0.03 }); for (let i = 0; i < 5; i++) { const w = 0.46 - i * 0.065; k.box(w, 0.24, w, 0, 0.18 + i * 0.3, 0, 0xcfc4a8, { grad: 0.2 }); k.box(w + 0.16, 0.06, w + 0.16, 0, 0.42 + i * 0.3, 0, 0x9d937c, { bev: 0.02 }); } k.cyl(0.07, 0.01, 0.36, 0, 1.68, 0, GOLD, 6); }); block(x, z, 0.6); }
  for (const [x, z, y] of [[12.6, -0.8, 2.9], [10.4, -2.5, 2.9], [7.9, -0.3, 2.9], [5.4, 0.6, 0], [6.4, -2.2, 0], [13.9, -2.4, 0], [9.8, 4.6, 0]]) { cloudPine(k, x, y, z, 1.05); if (!y) block(x, z, 0.6); }
}

function jiangnan(k: Kit) {
  const R = k.rand, H = (x: number, z: number, ry: number, w: number, o: Partial<{ horse: boolean; h: number; d: number; chim: boolean }> = {}) => { house(k, x, z, ry, { w, d: o.d ?? 0.95, h: o.h ?? 0.72, horse: o.horse, chim: o.chim }); block(x, z, w * 0.75); };
  H(18.2, -3, 1.57, 1.5, { horse: true }); H(18.1, -1, 1.57, 1.3, { chim: true }); H(19.75, 0.35, 0, 1.4, { horse: true }); H(19.2, 3.9, 0.25, 1.4, { horse: true }); H(17.9, 5.1, 0.3, 1.1);
  H(29.8, -4.8, 0.15, 1.5, { horse: true }); H(28, -5.95, 0.1, 1.1); H(30.7, -3, -1.5, 1.3, { chim: true }); H(29.1, -2, 0, 1.4, { horse: true, h: 1 }); H(30.8, -0.5, -1.57, 1.3); H(29.9, 1.38, -1.4, 1.5, { horse: true, h: 1 }); H(30.8, 3.1, -1.57, 1.3, { chim: true }); H(30.25, 4.6, -0.1, 1.3, { horse: true }); H(30.7, 6, -0.1, 1.2); H(24, -3.9, 0.5, 1.2);
  hall(k, 25.9, -1.5, 0.3, { w: 0.6, d: 0.6, h: 0.6, roof: TILE, rh: 0.44, plinth: 0.12, bays: 2, wall: 0xf1ece0 }); block(25.9, -1.5, 0.8);
  // 碼頭
  for (let i = 0; i < 10; i++) k.box(1.7, 0.07, 0.24, 27, 0.02, 4.45 + i * 0.28, i % 2 ? 0xa86a35 : 0xbd7c42); for (const s of [-1, 1]) for (const z of [5.4, 6.2, 7]) k.cyl(0.06, 0.06, 1.4, 27 + s * 0.8, -1, z, WOOD_D, 6);
  boat(k, 24.4, 3.6, 1.2, 0.8, { hut: true }); boat(k, 22.4, -2.8, 1.2, 0.7, { hut: true });
  for (const [x, z] of [[26.9, -5.6], [24.6, -5.7], [28.7, 2.7], [31, -6.2], [17.6, 3.6], [20.6, 3.9], [29.9, 7]]) { if (roadDist(x, z) > 1) { tree(k, x, 0, z, 0.95, 0x7fbf4a); block(x, z, 0.5); } }
  lantern(k, 28.7, 0, 0.5); lantern(k, 26.05, 0, 3.1); block(26.2, 3.1, 0.7);
  void R;
}

function lake(k: Kit) {
  block(25.6, 17.8, 5); block(17.4, 12.2, 3.4); block(13.8, 19.6, 3.4);
  // 歸雲莊
  hall(k, 17.8, 10.45, 0, { w: 1.5, d: 1.2, h: 0.8, tiers: 3, roof: TILE, rh: 0.78, shrink: 0.8, plinth: 0.24, rail: RED });
  house(k, 19.85, 10.9, -1.57, { w: 1.1, d: 0.9, h: 0.7, horse: true }); house(k, 15.3, 13.75, -0.55, { w: 1.2, d: 0.9, h: 0.66, horse: true }); house(k, 19, 14.25, 0.4, { w: 0.9, d: 0.8, h: 0.66 });
  boat(k, 23.8, 13.6, 0.9, 1.05, { mast: true }); boat(k, 12.6, 14.6, -1.1, 0.8, { hut: true }); boat(k, 25.6, 11, -0.5, 0.85, { hut: true }); boat(k, 19.6, 7.9, 0.5, 0.75, { hut: true });
  tree(k, 16.4, 9.7, 0, 0.01); for (const [x, z] of [[15.7, 10.1]]) tree(k, x, 0, z, 0.8, 0x7fbf4a);
  lantern(k, 16, 0, 12.2); lantern(k, 18.7, 0, 11.95);
  // 荷葉
  const R = k.rand; for (let i = 0; i < 46; i++) { const c = [[13.2, 11.2], [21.7, 7.4], [18.6, 7.6], [11.6, 21]][i % 4], x = c[0] + (R() - 0.5) * 2.2, z = c[1] + (R() - 0.5) * 1.6; if (isLand(x, z)) continue; const s = 0.14 + R() * 0.14; k.cyl(s, s, 0.02, x, -0.42, z, R() > 0.5 ? 0x4f9f4c : 0x6cb54f, 9); if (R() > 0.72) { k.ball(0.08, x, -0.34, z, 0xff9ec0, { d: 0, sy: 0.9 }); } }
  // 南島
  const H = (x: number, z: number, ry: number, w: number, horse = false) => house(k, x, z, ry, { w, d: 0.92, h: 0.7, horse });
  H(14, 17.45, 0, 1.3, true); H(15.5, 18.1, -1.5, 0.9); H(12.2, 21.5, 0.2, 1.4, true); H(14.15, 21.7, 0, 1.2);
  hall(k, 15.92, 21.4, 0, { w: 0.6, d: 0.6, h: 0.55, tiers: 2, roof: TILE, rh: 0.44, plinth: 0.12, bays: 2 }); tree(k, 12.2, 0, 17.6, 0.9, 0x7fbf4a); tree(k, 13.2, 0, 22.3, 0.7, 0x7fbf4a);
  // 桃花島
  for (const [x, z, s] of [[23.5, 15.8, 0.85], [27.7, 15.9, 1.1], [28.8, 17, 0.95], [28.8, 19.1, 1], [23, 20.4, 0.72], [24.9, 20, 0.8], [27, 20.1, 0.9]]) cherry(k, x, 0, z, s);
  hall(k, 27.2, 17.9, -0.5, { w: 0.85, d: 0.85, h: 0.66, roof: 0x4b6f8f, rh: 0.6, plinth: 0.2, bays: 2, wall: 0xf0e6dc });
  for (const [x, z, r, h] of [[21.8, 16.2, 0.4, 0.5], [29.7, 20.6, 0.6, 0.55], [24.3, 21.6, 0.5, 0.35], [30, 16.4, 0.4, 0.6], [22, 20.9, 0.35, 0.3]]) k.rock(x, -0.75, z, r, h + 0.5, 0xe08f9b, { n: 7, top: 0xf6b9c0 });
}

function village(k: Kit) {
  // 牛家村、臨安一帶
  hamlet(k, 1.2, 13.6, -0.2); house(k, -4.7, 14.2, 0.9, { w: 1.4, d: 0.95, h: 0.62, wall: 0xc47a38, roof: 0x8a7143, chim: true }); block(-4.7, 14.2, 1.1);
  k.cyl(0.04, 0.04, 1.7, -3.5, 0, 14.6, WOOD_D, 6); k.box(0.5, 0.62, 0.03, -3.22, 0.95, 14.6, 0xf3ead2); k.box(0.22, 0.24, 0.05, -3.22, 1.14, 14.6, RED);
  const H = (x: number, z: number, ry: number, w: number, horse = false, chim = false) => { house(k, x, z, ry, { w, d: 0.95, h: 0.7, horse, chim }); block(x, z, w * 0.75); };
  H(4.6, 14.2, 0.05, 1.4, true); H(6.6, 14, -0.1, 1.3, false, true); H(8.5, 14.6, -0.15, 1.3, true); H(9.6, 12.8, -0.6, 1.2); H(5.75, 15.55, 0, 1); H(8, 11.7, -0.2, 1.2, true);
  H(0.8, 19, 0.15, 1.5, true, true); H(3.2, 19.3, 0, 1.5, true); H(5.6, 19.7, -0.1, 1.3); H(1.8, 21.4, 0.05, 1.3); H(4.4, 21.6, 0, 1.5, true); H(6.9, 21.5, -0.1, 1.2, false, true); H(-1.4, 20.9, 0.1, 1.2);
}

function hills(k: Kit) {
  const R = k.rand, c = 0x62bd84, c2 = 0x1f7560;
  const D: [number, number, number, number][] = [[-29.3, 9.2, 2.4, 6], [-29.9, 13.4, 1.9, 4.6], [-29.4, 17.4, 2.2, 3.9], [-25.6, 7.9, 1.8, 4.3], [-21.7, 10.2, 1.4, 3], [-27.4, 5.9, 1.2, 2.1], [-30.6, 6, 1, 2.5], [-9.4, 14.4, 1.6, 4.1], [-8.4, 16.7, 1.1, 2.3], [-10.1, 11.9, 0.9, 2], [-27.6, 20.6, 1.8, 2.3], [-23.6, 20.9, 1.5, 1.7], [-18.6, 20.9, 1.6, 1.8], [-15.2, 21.3, 1.3, 1.5], [-15.6, 14.8, 0.9, 1.6], [-12.4, 21.6, 0.9, 1]];
  for (const [x, z, r, h] of D) { k.peak(x, z, r, h, { c, c2, dome: 1, n: 12, woods: 0.42 }); block(x, z, r * 0.95); }
  const g = 0x8c8c7c;
  mesa(k, -25.3, 12.4, 2.75, 2.14, g, 0x5fa04a, 13, a => a > 1 && a < 2.1); k.rock(-24.8, -0.1, 14.1, 1.35, 2.31, g, { n: 9, top: 0xc9c3b2, chamfer: 0.95, taper: 0.96 });
  flight(k, 'wudang', 0xc3bdae);
  hall(k, -25.4, 11.9, 0, { w: 2.1, d: 1.4, h: 0.78, tiers: 2, kind: 'xie', roof: TILE_G, wall: 0x9a5a34, rh: 0.86, plinth: 0.28, col: 0x7a3f1d }, 2.06);
  paifang(k, -24.3, 0, 17.35, 0, 2.3, 3.4, TILE_G); cloudPine(k, -27.3, 2.05, 13, 0.9); cloudPine(k, -23.3, 2.05, 12.3, 0.8);
  mesa(k, -12.6, 11.9, 2, 1.84, g, 0x5fa04a, 11, a => a > 1.1 && a < 2.1); k.rock(-12.6, -0.1, 13.2, 1.2, 2.01, g, { n: 9, top: 0xc9c3b2, chamfer: 0.95, taper: 0.96 });
  flight(k, 'gumu', 0xb9b4a6);
  hall(k, -12.6, 11.1, 0, { w: 1.35, d: 1, h: 0.72, tiers: 1, roof: TILE_J, wall: 0x6d6a62, rh: 0.8, plinth: 0.24, col: 0x5a564e }, 1.78);
  for (const s of [-1, 1]) k.at(-12.6 + s * 1.05, 1.86, 12.5, 0, 1, () => { k.box(0.3, 0.1, 0.2, 0, 0, 0, STONE); k.box(0.22, 0.55, 0.1, 0, 0.1, 0, 0x8d897e, { bev: 0.03 }); });
  let n = 0;
  for (let i = 0; i < 2600 && n < 150; i++) {
    const q = [[-19.6, 12.6, 2.4], [-15.4, 12, 1.9], [-16.4, 16.6, 1.7], [-22.4, 15, 1.5], [-9.8, 19, 1.5], [-14.6, 19.8, 1.5], [-22, 7, 1.8]][i % 7], a = R() * 6.28, r = Math.sqrt(R()) * q[2], x = q[0] + Math.cos(a) * r, z = q[1] + Math.sin(a) * r;
    if (free(x, z, 0.3)) { bamboo(k, x, 0, z, 0.85 + R() * 0.3); occ.push([x, z, 0.14]); n++; }
  }
}

function wild(k: Kit) {
  const R = rng(99); k.rand = R;
  hamlet(k, 5.7, -8.7, 0.1); hamlet(k, -10.1, 3.3, 0.35); hamlet(k, -1.2, 6.5, -0.05, true);
  for (const b of BRIDGES) bridge(k, b.a, b.b, b.h, 1.8);
  let n = 0;
  for (let i = 0; i < 3500 && n < 120; i++) {
    const x = R() * 62 - 31, z = R() * 44 - 22; if (x < -13.5 && z < 7) continue; if (z < -9.5 && x > 2 && x < 20) continue; if (x < -9 && z < -7) continue;
    if (!free(x, z, 0.42)) continue;
    if (x < -8 && z > 7) pine(k, x, 0, z, 0.75 + R() * 0.5); else tree(k, x, 0, z, 0.8 + R() * 0.55, R() > 0.93 ? 0xd98a3a : undefined);
    block(x, z, 0.5); n++;
    if (R() > 0.45) { const a = R() * 6.28, xx = x + Math.cos(a) * 0.75, zz = z + Math.sin(a) * 0.75; if (free(xx, zz, 0.2)) bush(k, xx, 0, zz, 1); }
  }
  for (let i = 0, m = 0; i < 900 && m < 46; i++) { const x = R() * 60 - 30, z = R() * 44 - 22; if (free(x, z, 0.3)) { stones(k, x, 0, z, 0.8 + R() * 0.5, x < -13 && z < 6 ? 0xc98a52 : 0x9b968c); block(x, z, 0.6); m++; } }
}

/** 分區建模，回傳各區生成函數，方便顯示載入進度 */
export function landmarkJobs(mat: THREE.Material, out: THREE.Group): (() => number)[] {
  const f = [desert, snow, guangming, city, shaolin, jiangnan, lake, village, hills, wild];
  return f.map((fn, i) => () => { const k = new Kit(); k.rand = rng(100 + i * 17); k.cuts = Object.values(STAIRS); fn(k); const t = k.tris, m = k.build(mat); m.name = fn.name; out.add(m); return t; });
}
export type { V3 }; void WHITE; void rail;
