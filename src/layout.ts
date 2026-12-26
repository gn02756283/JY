import * as THREE from 'three';
import { V3, fbm, inPoly, noise, smooth } from './util';

// 棋盤座標：x 由西(-32)到東(32)，z 由北(-23)到南(23)。位置由概念圖透視反算而來。
export const HX = 32, HZ = 23, CH = 2.6;

type P2 = [number, number];
export type Pt = [number, number, number?]; // x, z, 高度

export interface PlaceInfo { name: string; note: string; h: number }
export interface NodeDef { p: Pt; place?: PlaceInfo }

// ────────── 改地名在這裡 ──────────
export const NODES: Record<string, NodeDef> = {
  xiangyang: { p: [-0.4, 0.9], place: { name: '襄陽城', note: '城高池深，郭靖黃蓉在此守城。', h: 5.2 } },
  gate: { p: [-19, -9.6] },
  baituo: { p: [-23.5, -13.7, 4.3], place: { name: '白駝山莊', note: '大漠深處，西毒歐陽鋒的居所。', h: 6 } },
  damo: { p: [-24.6, -0.6], place: { name: '大漠', note: '黃沙萬里，蒙古鐵騎往來之地。', h: 2.6 } },
  wj: { p: [-13.1, -4.6] },
  north: { p: [-0.8, -10] },
  snow: { p: [5, -12.7] },
  lingjiu: { p: [6.2, -16.7, 2.7], place: { name: '靈鷲宮', note: '天山縹緲峰上，冰雪終年不化。', h: 4 } },
  snow2: { p: [17, -14.6] },
  gmf: { p: [19.7, -12] },
  gmd: { p: [25, -14, 5], place: { name: '光明頂', note: '明教總壇，一夫當關的險峰。', h: 6 } },
  east: { p: [2.9, -4.9] },
  sw: { p: [-5.8, 3.4] },
  west: { p: [-8.1, 7.3] },
  mid: { p: [-2, 10.4] },
  slj: { p: [4.4, 5.3] },
  shaolin: { p: [7.9, 2.9, 3], place: { name: '少林寺', note: '天下武功出少林，藏經閣就在寺中。', h: 6 } },
  se: { p: [8.4, 7.6] },
  te: { p: [16.3, 2] },
  ne: { p: [18, -6.9] },
  jiangnan: { p: [27.6, 1.7], place: { name: '江南水鄉', note: '白牆黛瓦，江南七怪的故里。', h: 3.4 } },
  guiyun: { p: [17, 13], place: { name: '歸雲莊', note: '太湖之上，陸乘風的水上莊園。', h: 4.8 } },
  niujia: { p: [-1.7, 15.6], place: { name: '牛家村', note: '臨安城外，郭楊兩家的故事由此開始。', h: 3.2 } },
  lakeS: { p: [13.7, 19.4] },
  taohua: { p: [25.2, 17.8], place: { name: '桃花島', note: '桃花開遍，黃藥師的奇門陣法就在其中。', h: 4.6 } },
  south: { p: [-9.3, 20.6] },
  bam: { p: [-17.4, 12.6] },
  bam2: { p: [-20.2, 17.6] },
  bam3: { p: [-13, 17.8] },
  wudang: { p: [-24.8, 14.3, 2.2], place: { name: '武當山', note: '雲霧之間，張三丰開宗立派。', h: 4.4 } },
  gumu: { p: [-12.6, 13.3, 1.9], place: { name: '古墓', note: '活死人墓，小龍女長居於此。', h: 4.2 } },
};

export interface EdgeDef { a: string; b: string; pts?: Pt[]; n?: number; kind?: 'sea' | 'stair'; at?: number[] } // at：指定各格位置（0 至 1）
export const EDGES: EdgeDef[] = [
  { a: 'gate', b: 'baituo', pts: [[-20, -10.3, 0]], n: 0, kind: 'stair' },
  { a: 'gate', b: 'wj', pts: [[-16.4, -7.2]] },
  { a: 'gate', b: 'damo', pts: [[-20.6, -6.4], [-23.4, -4.2]] },
  { a: 'damo', b: 'bam', pts: [[-23.4, 3], [-19.4, 6.6], [-17.8, 9.4]] },
  { a: 'wj', b: 'north', pts: [[-9.6, -7.5], [-5.4, -10.4]] },
  { a: 'north', b: 'snow', pts: [[2, -11.7]] },
  { a: 'snow', b: 'lingjiu', pts: [[5.4, -13.5, 0]], n: 0, kind: 'stair' },
  { a: 'snow', b: 'snow2', pts: [[9, -11.6], [13.4, -12.2]] },
  { a: 'snow2', b: 'gmf', pts: [[18.2, -13]] },
  { a: 'gmf', b: 'gmd', pts: [[20.5, -12.2, 0]], n: 0, kind: 'stair' },
  { a: 'snow2', b: 'ne', pts: [[17.4, -11], [18.2, -9]] },
  { a: 'north', b: 'east', pts: [[0.6, -7.2]] },
  { a: 'east', b: 'ne', pts: [[7.4, -5.6], [12.6, -7.3]] },
  { a: 'east', b: 'xiangyang', pts: [[2.6, -1.8]] },
  { a: 'xiangyang', b: 'sw', pts: [[-2.8, 2.7]] },
  { a: 'sw', b: 'wj', pts: [[-9, 0.6], [-12, -2.4]] },
  { a: 'sw', b: 'west', pts: [[-6.6, 5.6]] },
  { a: 'wj', b: 'west', pts: [[-14, -1], [-13.8, 3], [-11.6, 6]] },
  { a: 'xiangyang', b: 'slj', pts: [[1.8, 3]] },
  { a: 'slj', b: 'se', pts: [[6.4, 6.9]] },
  { a: 'slj', b: 'shaolin', pts: [[5.2, 4.9, 0]], n: 0, kind: 'stair' },
  { a: 'west', b: 'mid', pts: [[-5, 9.2]] },
  { a: 'mid', b: 'se', pts: [[3, 9.3]] },
  { a: 'se', b: 'te', pts: [[12.6, 6], [15.4, 4.2]] },
  { a: 'te', b: 'ne', pts: [[16.2, -1.4], [16.6, -4.6]] },
  { a: 'ne', b: 'jiangnan', pts: [[19.2, -7.2], [21.45, -6.65], [23.7, -6.1], [26.4, -4.4], [27.6, -1.4]] },
  { a: 'te', b: 'jiangnan', pts: [[19, 2.1], [21, 2.05], [23.8, 1.975], [26.6, 1.9]] },
  { a: 'se', b: 'guiyun', pts: [[11, 9.45], [13, 10.475], [15, 11.5]] },
  { a: 'mid', b: 'niujia', pts: [[-2.2, 13]] },
  { a: 'niujia', b: 'south', pts: [[-3.4, 18.4], [-6.4, 20.2]] },
  { a: 'niujia', b: 'lakeS', pts: [[2.6, 16.4], [5.8, 17.1], [7.6, 17.6], [9.7, 18.175], [11.8, 18.75]] },
  { a: 'west', b: 'bam', pts: [[-11, 8.2], [-15.2, 8.8]] },
  { a: 'south', b: 'bam3', pts: [[-11.6, 19.6]] },
  { a: 'bam3', b: 'bam2', pts: [[-16.4, 18.4]] },
  { a: 'bam2', b: 'bam', pts: [[-19.4, 15]] },
  { a: 'bam3', b: 'gumu', pts: [[-12.7, 16.3, 0]], n: 0, kind: 'stair' },
  { a: 'bam2', b: 'wudang', pts: [[-22.4, 18.3, 0], [-23.9, 18.5, 0], [-24.3, 17.2, 0]], n: 0, kind: 'stair' },
  { a: 'jiangnan', b: 'guiyun', pts: [[27, 4.8], [27, 6.3], [26.9, 7.6], [25.2, 9], [22.8, 11.2], [20.6, 12.75]], kind: 'sea', at: [0.2, 0.4, 0.6, 0.825] },
  { a: 'jiangnan', b: 'taohua', pts: [[28.35, 4], [28.8, 6.1], [29.4, 9.6], [27.2, 13], [25.8, 15.6]], kind: 'sea' },
  { a: 'guiyun', b: 'taohua', pts: [[17.25, 15.3], [19.2, 16.9], [22.4, 17.4]], kind: 'sea', at: [0.33, 0.57] },
  { a: 'lakeS', b: 'taohua', pts: [[16.4, 19.6], [18.6, 20.2], [20.8, 19.8], [22.6, 19]], kind: 'sea', at: [0.35, 0.57] },
];

// 陸地輪廓
const curve = (pts: P2[], closed = false, n = 90): P2[] => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), closed, 'centripetal').getSpacedPoints(n).map(p => [p.x, p.z]);
const EX = 32.05, EZ = 23.05;
const mainBank = curve([[EX, -10.4], [27, -9.7], [23, -9.1], [20.7, -8.3], [19.7, -6.4], [19.4, -4.2], [20.2, -2], [21.6, 0], [22.3, 2.2], [21.6, 4.3], [19, 5.9], [15.6, 7.2], [13, 8.8], [11.7, 10.8], [11, 13.6], [9.5, 16], [8.5, 18.6], [8.2, EZ]]);
const eastBank = curve([[EX, -7.4], [28, -7.1], [24.8, -6.9], [23, -5.6], [22.5, -4], [23.6, -1.8], [25.3, 0.3], [25.9, 2.2], [25.6, 4.4], [27, 6.3], [29.5, 7.6], [EX, 7.7]], false, 60);
export const LANDS: P2[][] = [
  [[-HX + CH, -EZ], [HX - CH, -EZ], [EX, -HZ + CH], ...mainBank, [-HX + CH, EZ], [-EX, HZ - CH], [-EX, -HZ + CH]],
  eastBank,
  curve([[14.2, 10.6], [16.4, 9.2], [19.4, 9.2], [21.2, 10.8], [20.9, 13.4], [18.6, 15.4], [15.6, 15.2], [13.8, 13.2]], true, 60),
  [...curve([[10.9, EZ], [10.7, 20], [11.2, 17.4], [13, 16.4], [15.4, 16.7], [16.8, 18.8], [16.9, EZ]], false, 50)],
  curve([[21.6, 17.4], [22.6, 15.4], [24.6, 15.6], [26.4, 14.6], [28.8, 15.4], [29, 17.4], [29.9, 19.2], [28, 20.9], [25.8, 20.3], [23.6, 21.2], [21.8, 19.8]], true, 80),
];
export const CANYON: P2[] = curve([[-13.6, -14.4], [-11.6, -14.2], [-10.7, -12.4], [-11.1, -10.6], [-10.4, -9], [-11.8, -8.2], [-13, -9.4], [-13.2, -11], [-14.4, -12.6]], true, 40);
export const isLand = (x: number, z: number) => LANDS.some(p => inPoly(x, z, p));

export interface Bridge { a: P2; b: P2; h: number }
export const BRIDGES: Bridge[] = [
  { a: [19.2, -7.2], b: [23.7, -6.1], h: 1 }, { a: [21, 2.05], b: [26.6, 1.9], h: 1.1 },
  { a: [11, 9.45], b: [15, 11.5], h: 1 }, { a: [7.6, 17.6], b: [11.8, 18.75], h: 1 },
];

const TRAIL: P2[] = [[-19, -9.6], [-20.6, -6.4], [-23.4, -4.2], [-24.6, -0.6], [-23.4, 3], [-19.4, 6.6], [-16.4, -7.2], [-13.1, -4.6], [-14, -1], [-13.8, 3]];
const trail = [TRAIL.slice(0, 6), [TRAIL[0], TRAIL[6], TRAIL[7], TRAIL[8], TRAIL[9]]].flatMap(l => curve(l, false, 40));
export function duneH(x: number, z: number) {
  const dx = (x + 22.8) / 9.2, dz = (z + 0.7) / 6.2, d = Math.hypot(dx, dz);
  if (d > 1 || x < -HX) return -0.12;
  const w = noise(x * 0.16 + 3, z * 0.16) * 3.2, r = 1 - Math.abs(2 * noise(x * 0.17 + w * 0.32, z * 0.26 + w * 0.5) - 1);
  let q = 1e9; for (const p of trail) q = Math.min(q, (p[0] - x) ** 2 + (p[1] - z) ** 2);
  const lee = smooth(0.7, 3.4, Math.sqrt(q)); // 沙丘在小徑旁收低
  return smooth(1, 0.62, d) * (0.03 + lee * (0.25 + 2.5 * Math.pow(r, 1.6) + 0.3 * fbm(x * 0.3, z * 0.3))) - 0.12 * smooth(0.6, 1, d);
}
/** 水鄉碼頭的木板面 */
const DOCK = { x: 27, z0: 4.3, z1: 7.1, y: 0.09 };
export function groundY(x: number, z: number) {
  let y = Math.max(0, duneH(x, z)); if (Math.abs(x - DOCK.x) < 0.85 && z > DOCK.z0 && z < DOCK.z1) y = DOCK.y;
  for (const { a, b, h } of BRIDGES) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = ((x - a[0]) * dx + (z - a[1]) * dz) / l2;
    if (t > 0 && t < 1 && Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / Math.sqrt(l2) < 0.9) y = Math.max(y, h * Math.sin(Math.PI * t) + 0.1);
  }
  return y;
}

export const SEA_Y = -0.34;
export type TileKind = 'node' | 'step' | 'sea' | 'place';
export interface Link { to: number; path: THREE.Vector3[]; stair: boolean }
export interface Tile { id: number; pos: THREE.Vector3; kind: TileKind; key?: string; place?: PlaceInfo; links: Link[] }

export const SPACING = 3.9;
export const tiles: Tile[] = [];
export const byKey: Record<string, Tile> = {};
/** 道路中心線（供地面繪圖和避開種樹） */
export const roads: { pts: THREE.Vector3[]; kind?: string }[] = [];

const surf = (x: number, z: number, y: number) => (isLand(x, z) || groundY(x, z) > 0 ? Math.max(y, groundY(x, z)) : SEA_Y);
for (const [key, d] of Object.entries(NODES)) {
  const t: Tile = { id: tiles.length, pos: new THREE.Vector3(d.p[0], d.p[2] ?? groundY(d.p[0], d.p[1]), d.p[1]), kind: d.place ? 'place' : 'node', key, place: d.place, links: [] };
  tiles.push(t); byKey[key] = t;
}
/** 石階：由梯腳直上平台邊；建模、走法和山石避讓都用這一份資料 */
export const LANDING = 0.95;
export const STAIRS: Record<string, { a: V3; b: V3; w: number }> = {};
for (const e of EDGES) if (e.kind === 'stair') {
  const s = e.pts![e.pts!.length - 1], B = byKey[e.b].pos, d = Math.hypot(B.x - s[0], B.z - s[1]), k = 1 - LANDING / d;
  STAIRS[e.b] = { a: [s[0], 0, s[1]], b: [s[0] + (B.x - s[0]) * k, B.y, s[1] + (B.z - s[1]) * k], w: 1.3 };
}
for (const e of EDGES) {
  const A = byKey[e.a], B = byKey[e.b];
  const raw = [A.pos, ...(e.pts ?? []).map(p => new THREE.Vector3(p[0], p[2] ?? 0, p[1])), B.pos];
  const c = new THREE.CatmullRomCurve3(raw.map(v => v.clone()), false, 'centripetal');
  const L = c.getLength();
  // 橋上的格固定在橋頂正中，其餘路段平均分格，這樣不會有格懸在橋邊或卡住欄杆
  const stops = [0]; const samp = Array.from({ length: 401 }, (_, i) => c.getPointAt(i / 400));
  for (const { a, b } of BRIDGES) { const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; let bi = -1, bd = 0.5; samp.forEach((p, i) => { const d = Math.hypot(p.x - mx, p.z - mz); if (d < bd) { bd = d; bi = i; } }); if (bi > 0) stops.push(bi / 400); }
  stops.push(1); stops.sort((p, q) => p - q);
  const us: number[] = [0]; for (let i = 1; i < stops.length; i++) { const l = stops[i] - stops[i - 1], m = Math.max(1, e.n !== undefined ? e.n + 1 : Math.round((l * L) / SPACING)); for (let j = 1; j <= m; j++) us.push(stops[i - 1] + (l * j) / m); }
  if (e.at) us.splice(0, us.length, 0, ...e.at, 1);
  const n = us.length - 2;
  const flatC = e.kind === 'stair' ? new THREE.CatmullRomCurve3(raw.slice(0, -1).map(v => v.clone()), false, 'centripetal') : null, flat = flatC?.getLength() ?? 0, SL = flat + Math.hypot(B.pos.x - raw[raw.length - 2].x, B.pos.z - raw[raw.length - 2].z);
  const at = (u: number) => {
    const p = c.getPointAt(u);
    if (e.kind === 'stair') { // 平路用曲線，之後沿石階直上
      const st = STAIRS[e.b], r = u * SL; if (r < flat) flatC!.getPointAt(r / flat, p); else p.lerpVectors(raw[raw.length - 2], B.pos, (r - flat) / (SL - flat));
      p.y = stairY(st, p.x, p.z);
    } else p.y = surf(p.x, p.z, 0);
    return p;
  };
  roads.push({ pts: Array.from({ length: 41 }, (_, i) => at(i / 40)), kind: e.kind });
  let prev = A;
  for (let i = 1; i <= n + 1; i++) {
    const u1 = us[i], u0 = us[i - 1];
    let cur = B;
    if (i <= n) { const p = at(u1); cur = { id: tiles.length, pos: p, kind: p.y === SEA_Y ? 'sea' : 'step', links: [] }; tiles.push(cur); }
    const path = Array.from({ length: 21 }, (_, k) => at(u0 + ((u1 - u0) * k) / 20));
    path[0].copy(prev.pos); path[20].copy(cur.pos);
    prev.links.push({ to: cur.id, path, stair: e.kind === 'stair' });
    cur.links.push({ to: prev.id, path: path.slice().reverse(), stair: e.kind === 'stair' });
    prev = cur;
  }
}
/** 石階面高度：梯腳前為 0，梯頂後為平台高度 */
export function stairY({ a, b }: { a: V3; b: V3 }, x: number, z: number) {
  const dx = b[0] - a[0], dz = b[2] - a[2]; return b[1] * Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
}
/** 與最近道路的距離 */
export function roadDist(x: number, z: number) {
  let d = 1e9;
  for (const r of roads) for (const p of r.pts) d = Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2);
  return Math.sqrt(d);
}
/** 指定石階段的起終點，供建模使用 */
export const V = (x: number, y: number, z: number): V3 => [x, y, z];
