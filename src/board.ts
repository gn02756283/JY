import * as THREE from 'three';
import { SEA_Y, Tile, roads, tiles } from './layout';
import { rng } from './util';

function stoneTex(kind: 'small' | 'node' | 'place') {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!, R = rng(kind.length * 9);
  g.fillStyle = kind === 'small' ? '#aaa392' : '#9c978b'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = R() > 0.5 ? 'rgba(90,80,60,.10)' : 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(R() * 256, R() * 256, 1 + R() * 5, 0, 7); g.fill(); }
  const ring = (r: number, w: number, col: string) => { g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = w; g.beginPath(); g.arc(128, 130, r, 0, 7); g.stroke(); g.strokeStyle = col; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); };
  const dk = 'rgba(92,80,58,.85)';
  if (kind === 'small') { ring(98, 7, dk); g.fillStyle = 'rgba(92,80,58,.75)'; for (let i = 0; i < 4; i++) { g.save(); g.translate(128, 128); g.rotate(i * 1.5708); g.beginPath(); g.ellipse(0, -34, 13, 30, 0, 0, 7); g.fill(); g.restore(); } g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fill(); }
  else {
    ring(108, 6, dk); ring(94, 3, dk);
    if (kind === 'node') { // 八卦
      const tri = [0b111, 0b110, 0b101, 0b100, 0b000, 0b001, 0b010, 0b011];
      for (let i = 0; i < 8; i++) { g.save(); g.translate(128, 128); g.rotate((i * Math.PI) / 4); g.fillStyle = dk; for (let j = 0; j < 3; j++) { const y = -82 + j * 11; if ((tri[i] >> j) & 1) g.fillRect(-17, y, 34, 6); else { g.fillRect(-17, y, 14, 6); g.fillRect(3, y, 14, 6); } } g.restore(); }
      g.fillStyle = '#c9c2b0'; g.beginPath(); g.arc(128, 128, 38, 0, 7); g.fill(); g.fillStyle = '#4a4234'; g.beginPath(); g.arc(128, 128, 38, -1.5708, 1.5708); g.arc(128, 147, 19, 1.5708, -1.5708, true); g.arc(128, 109, 19, 1.5708, -1.5708); g.fill();
      g.fillStyle = '#4a4234'; g.beginPath(); g.arc(128, 147, 6, 0, 7); g.fill(); g.fillStyle = '#c9c2b0'; g.beginPath(); g.arc(128, 109, 6, 0, 7); g.fill(); g.strokeStyle = '#4a4234'; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 38, 0, 7); g.stroke();
    } else { // 地標：朱紅祥雲紋
      g.fillStyle = '#7b2a20'; g.beginPath(); g.arc(128, 128, 84, 0, 7); g.fill(); g.strokeStyle = '#b9995c'; g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 76, 0, 7); g.stroke();
      for (let i = 0; i < 6; i++) { g.save(); g.translate(128, 128); g.rotate((i * Math.PI) / 3); g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(0, -46, 15, 0.5, 5.2); g.stroke(); g.beginPath(); g.arc(0, -46, 5, 0, 5); g.stroke(); g.restore(); }
      g.fillStyle = '#b9995c'; g.beginPath(); g.arc(128, 128, 15, 0, 7); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** 棋盤格：路上小石墩、路口八卦石、地標紅石、水上木筏 */
export function buildTiles() {
  const grp = new THREE.Group();
  const lathe = (r: number, h: number) => { const g = new THREE.LatheGeometry([[r * 1.08, -0.05], [r * 1.1, h * 0.35], [r * 1.04, h * 0.8], [r * 0.96, h]].map(p => new THREE.Vector2(p[0], p[1])), 36); return g; };
  const make = (list: Tile[], r: number, h: number, kind: 'small' | 'node' | 'place', side: number) => {
    if (!list.length) return;
    const A = new THREE.InstancedMesh(lathe(r, h), new THREE.MeshStandardMaterial({ color: side, roughness: 0.7, side: THREE.DoubleSide }), list.length), B = new THREE.InstancedMesh(new THREE.CircleGeometry(r * 0.965, 36).rotateX(-Math.PI / 2).translate(0, h, 0), new THREE.MeshStandardMaterial({ map: stoneTex(kind), roughness: 0.62 }), list.length), M = new THREE.Matrix4();
    list.forEach((t, i) => { M.makeTranslation(t.pos.x, t.pos.y, t.pos.z); A.setMatrixAt(i, M); B.setMatrixAt(i, M); }); A.castShadow = A.receiveShadow = B.receiveShadow = true; grp.add(A, B);
  };
  make(tiles.filter(t => t.kind === 'step'), 0.62, 0.1, 'small', 0x8c8576); make(tiles.filter(t => t.kind === 'node'), 0.92, 0.13, 'node', 0x857f74); make(tiles.filter(t => t.kind === 'place'), 0.98, 0.14, 'place', 0x8a7650);
  make(tiles.filter(t => t.kind === 'sea'), 0.66, 0.08, 'small', 0x6b5038);
  // 航道浮標：概念圖的白色虛線
  const pts: THREE.Vector3[] = [];
  for (const r of roads) if (r.kind === 'sea') { const c = new THREE.CatmullRomCurve3(r.pts), n = Math.round(c.getLength() / 0.62); for (let i = 1; i < n; i++) { const p = c.getPointAt(i / n); if (Math.abs(p.y - SEA_Y) < 0.05 && tiles.every(t => t.kind !== 'sea' || t.pos.distanceTo(p) > 1)) pts.push(p); } }
  const D = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0xcfc9ba, roughness: 0.5 }), pts.length); pts.forEach((p, i) => D.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, -0.42, p.z))); grp.add(D);
  return grp;
}
export const tileTop = (t: Tile) => t.pos.y + (t.kind === 'step' ? 0.1 : t.kind === 'node' ? 0.13 : t.kind === 'place' ? 0.14 : 0.24);

// ───── 走法 ─────
/** 可走方向：不可回頭；死路則自動折返 */
export function exits(t: Tile, prev: number | null) { const o = t.links.filter(l => l.to !== prev); return o.length ? o : t.links; }
/** 剛好走 n 步可以停下的格 */
export function reachable(t: Tile, prev: number | null, n: number) {
  const out = new Set<number>(), seen = new Set<string>();
  const go = (id: number, p: number | null, k: number) => { const key = `${id},${p},${k}`; if (seen.has(key)) return; seen.add(key); if (!k) { out.add(id); return; } for (const l of exits(tiles[id], p)) go(l.to, id, k - 1); };
  go(t.id, prev, n); return out;
}
/** 沿某方向走，最先遇到的地標 */
export function ahead(from: number, to: number): { name: string; d: number } {
  let q: [number, number][] = [[to, from]]; const seen = new Set<string>();
  for (let d = 1; d < 40 && q.length; d++) {
    const nx: [number, number][] = [];
    for (const [id, p] of q) { const t = tiles[id]; if (t.place) return { name: t.place.name, d }; if (t.links.length === 1) continue; for (const l of t.links) if (l.to !== p) { const k = `${l.to},${id}`; if (!seen.has(k)) { seen.add(k); nx.push([l.to, id]); } } }
    q = nx;
  }
  return { name: '遠方', d: 0 };
}
