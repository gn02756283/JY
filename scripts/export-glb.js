// 開發用：把遊戲中的地圖和角色匯出成標準 GLB，供 Blender 或其他引擎使用。
// 先開始遊戲，再在 dev 頁面的主控台執行：await (await import('/scripts/export-glb.js')).exportAll()
// 注意：GLB 只有形狀、基本色和貼圖；瓦紋、木紋、賽璐璐明暗、描線、水波由 src/surface.ts 和 src/fx.ts 的著色器即時產生，不會匯出。
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
const MT = ['plain', 'tile', 'brick', 'wood', 'plaster', 'rock', 'leaf', 'snow', 'strata', 'lacquer', 'metal', 'stone', 'alpine', 'grass'];
const download = (name, buf) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf])); a.download = name; a.click(); };
const pack = o => new GLTFExporter().parseAsync(o, { binary: true, onlyVisible: false, maxTextureSize: 2048 });
/** 只留形狀、法線、顏色和貼圖座標 */
function clean(g, from, uv = true) {
  const o = new THREE.BufferGeometry(), P = g.attributes.position, K = g.attributes.color;
  o.setAttribute('position', P); if (g.attributes.normal) o.setAttribute('normal', g.attributes.normal); if (g.attributes.uv && uv) o.setAttribute('uv', g.attributes.uv);
  if (K) { const c = new Uint8Array(P.count * 4).fill(255), b = v => Math.max(0, Math.min(255, Math.round(v * 255))); for (let i = 0; i < P.count; i++) { c[i * 4] = b(K.getX(i)); c[i * 4 + 1] = b(K.getY(i)); c[i * 4 + 2] = b(K.getZ(i)); } o.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); }
  o.setIndex(from ?? g.index); return o;
}
const std = (map, color, vertexColors) => new THREE.MeshStandardMaterial({ map: map ?? null, color: color ?? 0xffffff, vertexColors, roughness: 0.8, side: THREE.DoubleSide });
/** 一個地區按建材拆成多個物件，名稱例如 shaolin_tile */
function zone(m) {
  const grp = new THREE.Group(), g = m.geometry, K = g.attributes.color, n = g.index ? g.index.count : g.attributes.position.count, by = new Map(); grp.name = m.name;
  for (let i = 0; i < n; i += 3) { const q = [0, 1, 2].map(k => (g.index ? g.index.getX(i + k) : i + k)), t = K && K.itemSize === 4 ? Math.round(K.getW(q[0]) * 16) : 0; if (!by.has(t)) by.set(t, []); by.get(t).push(...q); }
  for (const [t, idx] of by) { // 只取用到的頂點
    const map = new Map(), src = clean(g, null, false), o = new THREE.BufferGeometry(), I = idx.map(v => { if (!map.has(v)) map.set(v, map.size); return map.get(v); }), keys = [...map.keys()];
    for (const [name, a] of Object.entries(src.attributes)) { const s = a.itemSize, d = new a.array.constructor(keys.length * s); keys.forEach((v, i) => { for (let c = 0; c < s; c++) d[i * s + c] = a.array[v * s + c]; }); o.setAttribute(name, new THREE.BufferAttribute(d, s, a.normalized)); }
    o.setIndex(I); const mesh = new THREE.Mesh(o, std(null, null, true)); mesh.name = `${m.name}_${MT[t] ?? t}`; grp.add(mesh);
  }
  return grp;
}
export async function exportAll(save = download) {
  const { scene, pieces, tiles } = window.jy, log = {}, put = async (name, o) => { const b = await pack(o); log[name] = b.byteLength; await save(name, b); };
  const map = new THREE.Group(); map.name = 'JY_map';
  for (const z of ['desert', 'snow', 'guangming', 'city', 'shaolin', 'jiangnan', 'lake', 'village', 'hills', 'wild']) { const m = scene.getObjectByName(z); if (m) map.add(zone(m)); }
  await put('map-landmarks.glb', map);
  // 地面、河岸和木框（海面是平面加著色器，不匯出）
  const L = await import('/src/land.ts'), plain = root => { const g = new THREE.Group(); root.updateMatrixWorld(true); root.traverse(o => { if (!o.isMesh) return; const ms = [].concat(o.material), m0 = ms[0], m = new THREE.Mesh(clean(o.geometry), std(m0.map, m0.color, !!o.geometry.attributes.color && !m0.map)); m.applyMatrix4(o.matrixWorld); g.add(m); }); return g; };
  const land = plain(L.buildLand(L.groundTexture(2048), false)), frame = plain(L.buildFrame()), base = new THREE.Group(); land.name = 'land'; frame.name = 'frame'; base.name = 'JY_terrain'; base.add(land, frame);
  await put('map-terrain.glb', base);
  const props = new THREE.Group(), boat = plain(pieces[0].boat), die = plain(window.jy.die); boat.name = 'boat'; die.name = 'die'; props.name = 'JY_props'; props.add(boat, die); await put('props.glb', props);
  const nodes = new THREE.Group(), inst = []; nodes.name = 'JY_tiles'; scene.traverse(o => { if (o.isInstancedMesh && o.count === tiles.length) inst.push(o); });
  tiles.forEach(t => { const g = new THREE.Group(); g.name = `tile_${t.id}_${t.key || t.kind}`; g.position.copy(t.pos); for (const o of inst) g.add(new THREE.Mesh(o.geometry, std(o.material.map, o.material.color, false))); nodes.add(g); });
  await put('tiles.glb', nodes);
  for (const [i, p] of pieces.entries()) {
    const g = new THREE.Group(); g.name = p.hero.name; p.body.traverse(o => { if (!o.isMesh || o.name === 'xray') return; const m = new THREE.Mesh(clean(o.geometry, null, !!o.material.map), std(o.material.map, null, !o.material.map && !!o.geometry.attributes.color)); m.scale.copy(o.scale); m.position.copy(o.position); m.name = o.material.map ? 'figure' : 'part'; g.add(m); });
    await put(`hero-${['guojing', 'huangrong', 'yangguo', 'xiaolongnu'][i]}.glb`, g);
  }
  return log;
}
