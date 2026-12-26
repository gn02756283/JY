// 開發用：檢查棋格、走道有沒有與地形或建築重疊。
// 在 dev 頁面的主控台執行：(await import('/scripts/check-tiles.js')).check()
const MT = ['地面', '瓦', '磚', '木', '牆', '岩', '樹葉', '雪', '紅岩', '朱漆', '金屬', '石', '雪山', '草'];
/** 建築有沒有陷入山石：岩面高過建築底部的地方 */
export function buildings() {
  const out = {}, C = 0.2; for (const zone of ['desert', 'snow', 'guangming', 'city', 'shaolin', 'jiangnan', 'lake', 'village', 'hills', 'wild']) {
    const m = window.jy.scene.getObjectByName(zone), P = m.geometry.attributes.position, K = m.geometry.attributes.color, I = m.geometry.index, T = I ? I.count : P.count, rock = new Map(), at = i => I ? I.getX(i) : i, mt = i => Math.round(K.getW(i) * 16);
    for (let i = 0; i < T; i += 3) { const q = [at(i), at(i + 1), at(i + 2)]; if (![5, 8, 12].includes(mt(q[0]))) continue; const X = q.map(j => P.getX(j)), Y = q.map(j => P.getY(j)), Z = q.map(j => P.getZ(j)), D = (Z[1] - Z[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Z[0] - Z[2]); if (Math.abs(D) < 1e-9) continue;
      for (let gx = Math.ceil(Math.min(...X) / C); gx <= Math.max(...X) / C; gx++) for (let gz = Math.ceil(Math.min(...Z) / C); gz <= Math.max(...Z) / C; gz++) { const x = gx * C, z = gz * C, u = ((Z[1] - Z[2]) * (x - X[2]) + (X[2] - X[1]) * (z - Z[2])) / D, w = ((Z[2] - Z[0]) * (x - X[2]) + (X[0] - X[2]) * (z - Z[2])) / D; if (u < 0 || w < 0 || u + w > 1) continue; const h = u * Y[0] + w * Y[1] + (1 - u - w) * Y[2], k = `${gx},${gz}`; if (h > (rock.get(k) ?? -9)) rock.set(k, h); } }
    const hit = new Map(); for (let i = 0; i < P.count; i++) { if (![1, 2, 3, 4, 9].includes(mt(i))) continue; const x = P.getX(i), z = P.getZ(i), r = rock.get(`${Math.round(x / C)},${Math.round(z / C)}`); if (r !== undefined && r - P.getY(i) > 0.3) { const k = `(${Math.round(x)},${Math.round(z)})`, e = hit.get(k) ?? [0, 0]; e[0]++; e[1] = Math.max(e[1], r - P.getY(i)); hit.set(k, e); } }
    if (hit.size) out[zone] = [...hit].map(([k, e]) => `${k}×${e[0]} 深${e[1].toFixed(1)}`).join(' ');
  } return out;
}
/** 房屋互相重疊、壓路、伸出岸邊 */
export async function houses() {
  const { feet } = await import('/src/arch.ts'), { isLand, roads } = await import('/src/layout.ts'), out = [];
  const cor = (f, g = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const u = a * (f.w / 2 + g), v = b * (f.d / 2 + g), c = Math.cos(f.ry), s = Math.sin(f.ry); return [f.x + u * c + v * s, f.z - u * s + v * c]; });
  const sat = (A, B) => { let m = 9; for (const P of [A, B]) for (let i = 0; i < 2; i++) { const nx = P[i + 1][1] - P[i][1], nz = P[i][0] - P[i + 1][0], l = Math.hypot(nx, nz), pr = Q => { const t = Q.map(q => (q[0] * nx + q[1] * nz) / l); return [Math.min(...t), Math.max(...t)]; }, a = pr(A), b = pr(B); m = Math.min(m, Math.min(a[1], b[1]) - Math.max(a[0], b[0])); } return m; };
  const nm = f => `${f.kind}(${f.x.toFixed(1)},${f.z.toFixed(1)})`;
  feet.forEach((f, i) => { const F = cor(f); feet.slice(i + 1).forEach(g => { if (Math.abs(f.y - g.y) < 0.6 && Math.hypot(f.x - g.x, f.z - g.z) < 5) { const d = sat(F, cor(g)); if (d > 0.02) out.push(`${nm(f)} 與 ${nm(g)} 重疊 ${d.toFixed(2)}`); } }); if (f.y < 0.5) { const off = F.filter(p => !isLand(p[0], p[1])).length; if (off) out.push(`${nm(f)} 有 ${off} 角伸出岸邊`); } if (f.y < 0.5) for (const r of roads) if (r.pts.some(p => { const c = Math.cos(f.ry), s = Math.sin(f.ry), dx = p.x - f.x, dz = p.z - f.z; return Math.abs(dx * c - dz * s) < f.w / 2 + 0.45 && Math.abs(dx * s + dz * c) < f.d / 2 + 0.45; })) { out.push(`${nm(f)} 太近路`); break; } });
  return out;
}
export function check({ tileR = 0.68, bodyR = 0.5, tall = 2.3 } = {}) {
  const { scene, tiles } = window.jy, probes = [], cell = 1, grid = new Map();
  const ring = (x, z, R) => { const o = [[x, z]]; for (const [k, n] of [[0.55, 6], [1, 12]]) for (let i = 0; i < n; i++) o.push([x + Math.cos((i / n) * 6.2832) * R * k, z + Math.sin((i / n) * 6.2832) * R * k]); return o; };
  const add = (id, y, x, z, R, kind, path) => { for (const [a, b] of ring(x, z, R)) { let py = y; if (path) { let bd = 9; for (let i = 0; i < path.length - 1; i++) for (let f = 0; f < 1; f += 0.25) { const A = path[i], B = path[i + 1], d = Math.hypot(A.x + (B.x - A.x) * f - a, A.z + (B.z - A.z) * f - b); if (d < bd) { bd = d; py = A.y + (B.y - A.y) * f; } } } const p = { id, y: py, x: a, z: b, kind, hits: [] }; probes.push(p); const k = `${Math.floor(a / cell)},${Math.floor(b / cell)}`; (grid.get(k) ?? grid.set(k, []).get(k)).push(p); } };
  const label = t => t.place?.name ?? t.key ?? `#${t.id}`;
  for (const t of tiles) { add(`格 ${label(t)}(${t.id})`, t.pos.y, t.pos.x, t.pos.z, tileR, 'tile'); for (const l of t.links) if (l.to > t.id || l.stair && t.pos.y < tiles[l.to].pos.y) for (let i = 2; i < 19; i += l.stair ? 1 : 2) { const q = l.path[i]; add(`${l.stair ? '樓梯' : '路'} ${label(t)}→${label(tiles[l.to])} ${i}/20`, q.y, q.x, q.z, bodyR, l.stair ? 'stair' : 'path', l.stair ? l.path : null); } }
  const seen = new Set(), names = new Set(['desert', 'snow', 'guangming', 'city', 'shaolin', 'jiangnan', 'lake', 'village', 'hills', 'wild']);
  let tris = 0;
  scene.traverse(m => {
    if (!m.isMesh || m.isInstancedMesh || seen.has(m)) return; let n = null; for (let q = m; q; q = q.parent) if (names.has(q.name)) n = q.name; const land = !n && m.receiveShadow && m.geometry.attributes.uv && Array.isArray(m.material) || m.geometry.parameters?.widthSegments === 150; if (!n && !land) return; seen.add(m); m.updateWorldMatrix(true, false);
    const P = m.geometry.attributes.position, C = m.geometry.attributes.color, I = m.geometry.index, T = I ? I.count : P.count, v = new (m.position.constructor)(), W = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; }
    for (let i = 0; i < T; i += 3) {
      const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2, ax = W[a * 3], az = W[a * 3 + 2], bx = W[b * 3], bz = W[b * 3 + 2], cx = W[c * 3], cz = W[c * 3 + 2]; tris++;
      const D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-9) continue;
      const x0 = Math.floor(Math.min(ax, bx, cx) / cell), x1 = Math.floor(Math.max(ax, bx, cx) / cell), z0 = Math.floor(Math.min(az, bz, cz) / cell), z1 = Math.floor(Math.max(az, bz, cz) / cell);
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const L = grid.get(`${gx},${gz}`); if (L) for (const p of L) { const u = ((bz - cz) * (p.x - cx) + (cx - bx) * (p.z - cz)) / D, w = ((cz - az) * (p.x - cx) + (ax - cx) * (p.z - cz)) / D; if (u < -1e-6 || w < -1e-6 || u + w > 1.000001) continue; p.hits.push([u * W[a * 3 + 1] + w * W[b * 3 + 1] + (1 - u - w) * W[c * 3 + 1], land ? '地形' : `${n}/${MT[C ? Math.round(C.getW(a) * 16) : 0] ?? '?'}`]); } }
    }
  });
  // 棋格：石面高 0.1，任何東西高過 0.07 就是蓋住；樓梯容許一級的高低差
  const lim = { tile: 0.07, stair: 0.32, path: 0.3 }, out = new Map();
  for (const p of probes) for (const [h, n] of p.hits) { const d = h - p.y; if (n === '地形' && p.kind === 'path') continue; if (d > lim[p.kind] && d < tall) { const o = out.get(p.id) ?? out.set(p.id, {}).get(p.id); const e = o[n] ??= { pts: new Set(), lo: 9, hi: 0 }; e.pts.add(p); e.lo = Math.min(e.lo, d); e.hi = Math.max(e.hi, d); } }
  const flo = new Map(); for (const p of probes) if (p.kind === 'tile' && p.y > -0.3) { const top = Math.max(-9, ...p.hits.filter(q => q[0] < p.y + 0.12).map(q => q[0])); if (top < p.y - 0.12) flo.set(p.id, (flo.get(p.id) ?? 0) + 1); }
  // 兩格太近
  const near = []; for (const a of tiles) for (const b of tiles) if (a.id < b.id) { const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z); if (d < 1.7) near.push(`${label(a)}–${label(b)} ${d.toFixed(2)}`); }
  return { tiles: tiles.length, tris, overlap: [...out].map(([id, o]) => `${id}: ` + Object.entries(o).map(([n, e]) => `${n} ×${e.pts.size} (+${e.lo.toFixed(2)}~${e.hi.toFixed(2)})`).join('、')), floating: [...flo].map(([id, n]) => `${id} 懸空 ${n}/19`), near };
}
