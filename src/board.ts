import * as THREE from 'three';
import { SEA_Y, Tile, roads, tiles } from './layout';
import { rng } from './util';

function stoneTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!, R = rng(45);
  g.fillStyle = '#aaa392'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = R() > 0.5 ? 'rgba(90,80,60,.10)' : 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(R() * 256, R() * 256, 1 + R() * 5, 0, 7); g.fill(); }
  const ring = (r: number, w: number, col: string) => { g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = w; g.beginPath(); g.arc(128, 130, r, 0, 7); g.stroke(); g.strokeStyle = col; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); };
  ring(98, 7, 'rgba(92,80,58,.85)'); g.fillStyle = 'rgba(92,80,58,.75)'; for (let i = 0; i < 4; i++) { g.save(); g.translate(128, 128); g.rotate(i * 1.5708); g.beginPath(); g.ellipse(0, -34, 13, 30, 0, 0, 7); g.fill(); g.restore(); } g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** 棋盤格：全圖統一用同一款小石墩 */
const TR = 0.62, TH = 0.1;
export function buildTiles() {
  const grp = new THREE.Group(), n = tiles.length, M = new THREE.Matrix4();
  const lathe = new THREE.LatheGeometry([[TR * 1.08, -0.14], [TR * 1.1, TH * 0.35], [TR * 1.04, TH * 0.8], [TR * 0.96, TH]].map(p => new THREE.Vector2(p[0], p[1])), 36);
  const A = new THREE.InstancedMesh(lathe, new THREE.MeshStandardMaterial({ color: 0x8c8576, roughness: 0.7, side: THREE.DoubleSide }), n), B = new THREE.InstancedMesh(new THREE.CircleGeometry(TR * 0.965, 36).rotateX(-Math.PI / 2).translate(0, TH, 0), new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 0.62 }), n);
  tiles.forEach((t, i) => { M.makeTranslation(t.pos.x, t.pos.y, t.pos.z); A.setMatrixAt(i, M); B.setMatrixAt(i, M); }); A.castShadow = A.receiveShadow = B.receiveShadow = true; grp.add(A, B);
  // 航道浮標：概念圖的白色虛線
  const pts: THREE.Vector3[] = [];
  for (const r of roads) if (r.kind === 'sea') { const c = new THREE.CatmullRomCurve3(r.pts), n = Math.round(c.getLength() / 0.62); for (let i = 1; i < n; i++) { const p = c.getPointAt(i / n); if (Math.abs(p.y - SEA_Y) < 0.05 && tiles.every(t => t.kind !== 'sea' || t.pos.distanceTo(p) > 1)) pts.push(p); } }
  const D = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0xcfc9ba, roughness: 0.5 }), pts.length); pts.forEach((p, i) => D.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, -0.42, p.z))); grp.add(D);
  return grp;
}
export const tileTop = (t: Tile) => t.pos.y + (t.kind === 'sea' ? 0.24 : TH); // 水上連小船的高度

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
