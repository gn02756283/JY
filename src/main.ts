import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Link, byKey, tiles } from './layout';
import { buildFrame, buildLand, buildWater, groundTexture } from './land';
import { landmarkJobs } from './landmarks';
import { FinishShader, buildFx } from './fx';
import { HEROES, Piece, dieFacing, loadHeroes, makeDie, makePiece } from './pieces';
import { ahead, buildTiles, exits, reachable, tileTop } from './board';
import { DETAIL } from './kit';
import { air, worldMaterial } from './surface';
import { muted, setMuted, snd } from './audio';
import { clamp, lerp } from './util';
import { Arena } from './skill/arena';
import { MOVES } from './skill/moves';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const phone = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 500;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ───── 手感參數 ─────
const DEF = { sp: 1, hp: 1, dz: 21 };
const feel = { ...DEF };

// ───── 場景 ─────
const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('c'), antialias: true, powerPreference: 'high-performance' });
// 流暢模式沒有後期調色，改在色調映射時一併收柔，令兩種畫質顏色一致
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', 'vec3 CustomToneMapping( vec3 color ) { vec3 c = ACESFilmicToneMapping( color ); return mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, 1.08 ); }');
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.16;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(); scene.background = backdrop(); const haze = new THREE.Fog(0xcfe0ef, 100, 600); scene.fog = haze;
const camera = new THREE.PerspectiveCamera(32, 1, 1, 420); camera.position.set(-16, 48, 64);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(skyScene(), 0.02).texture; scene.environmentIntensity = 0.84;
/** 背景：手繪晴空，上深下淺 */
function backdrop() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512; const g = c.getContext('2d')!, d = g.createLinearGradient(0, 0, 0, 512);
  for (const [o, k] of [[0, '#6fb4ea'], [0.35, '#a5d4f4'], [0.7, '#d3ebf8'], [1, '#e6f2f4']] as const) d.addColorStop(o, k); g.fillStyle = d; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** 天空光：晴空、暖色地平線、泥色地面 */
function skyScene() {
  const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 v=normalize(d);vec3 c=mix(vec3(1.05,1.,.92),vec3(.26,.42,.72),pow(max(v.y,0.),.5));if(v.y>0.){vec2 q=v.xz/(v.y+.18)*2.;float k=smoothstep(.45,.75,n(q)*.6+n(q*2.3)*.4);c=mix(c,vec3(1.3),k*.7);}
    c=mix(c,vec3(.17,.135,.095),smoothstep(.02,-.12,v.y));gl_FragColor=vec4(c,1.);}` });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), m)); return s;
}
const sun = new THREE.DirectionalLight(0xffe5c2, 4.3); const SUN = new THREE.Vector3(-38, 36, 18).normalize(); sun.position.copy(SUN).multiplyScalar(60); sun.castShadow = true;
sun.shadow.mapSize.setScalar(phone ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 2, far: 130 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3.2;
const hemi = new THREE.HemisphereLight(0xbcd0ec, 0x8a7a55, 0.4); scene.add(sun, sun.target, hemi);
/** 陰影範圍跟隨鏡頭：拉近時集中解析度，邊緣更清晰；按像素對齊以免閃動 */
const sx = new THREE.Vector3(), sy = new THREE.Vector3(), sc = new THREE.Vector3();
function fitShadow() {
  const off = sc.copy(camera.position).sub(ctl.target), d = off.length(), low = Math.acos(clamp(off.y / d, -1, 1)) > 1.08, near = d < 14, mid = d < 30;
  const r = arena?.on ? 15 : low ? (near ? 26 : 44) : near ? 17 : mid ? 26 : 44, cam = sun.shadow.camera;
  if (cam.right !== r) { cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.updateProjectionMatrix(); sun.shadow.normalBias = 0.012 + r * 0.0009; }
  if (r === 44 || arena?.on) sc.set(0, 0, 0); else sc.copy(ctl.target).setY(0);
  sx.crossVectors(THREE.Object3D.DEFAULT_UP, SUN).normalize(); sy.crossVectors(SUN, sx); const px = (2 * r) / sun.shadow.mapSize.x, a = sc.dot(sx), b = sc.dot(sy);
  sc.addScaledVector(sx, Math.round(a / px) * px - a).addScaledVector(sy, Math.round(b / px) * px - b); sun.target.position.copy(sc); sun.position.copy(sc).addScaledVector(SUN, 64);
}
const floor = new THREE.Mesh(new THREE.CircleGeometry(230, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.2 })); floor.position.y = -2.7; floor.receiveShadow = true; scene.add(floor);
const ctl = new OrbitControls(camera, renderer.domElement); Object.assign(ctl, { enableDamping: true, dampingFactor: 0.09, minDistance: 6, maxDistance: 230, minPolarAngle: 0.12, maxPolarAngle: 1.36, rotateSpeed: 0.7, zoomSpeed: 0.9, panSpeed: 0.8 });

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const ao = new GTAOPass(scene, camera, 4, 4); ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 12, distanceFallOff: 1 }); ao.blendIntensity = 0.75;
const fin = new ShaderPass(FinishShader); composer.addPass(new RenderPass(scene, camera)); composer.addPass(ao); const glow = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.13, 0.6, 1.35); composer.addPass(glow); composer.addPass(fin); composer.addPass(new OutputPass());
Object.assign(fin.uniforms, { uA: air.uA }); fin.uniforms.tN.value = ao.normalTexture; fin.uniforms.tZ.value = ao.depthTexture; fin.uniforms.zNear.value = camera.near; fin.uniforms.zFar.value = camera.far;
let hq = !phone, dpr = 1, lite = false; // lite：流暢畫質仍跑不動時，再降解析度
function resize() {
  const w = innerWidth, h = innerHeight; dpr = Math.min(devicePixelRatio, hq ? 1.75 : phone ? 1.6 : 1.25) * (lite ? 0.7 : 1);
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); composer.setPixelRatio(dpr); composer.setSize(w, h); fin.uniforms.res.value.set(w * dpr, h * dpr); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ───── 動畫工具 ─────
type Anim = { t: number; d: number; f: (u: number) => void; ok: () => void };
const anims: Anim[] = [];
const play = (d: number, f: (u: number) => void) => new Promise<void>(ok => anims.push({ t: 0, d, f, ok }));
const wait = (d: number) => play(d, () => {});
const ease = (u: number) => u * u * (3 - 2 * u);
const next = () => new Promise<void>(r => setTimeout(r, 0));
const angle = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

// ───── 鏡頭 ─────
let follow = true, mapView = false; const focus = new THREE.Vector3(0, 0, 0), dir = new THREE.Vector3();
function wide() { // 直向手機把棋盤轉 90 度，長邊對齊螢幕
  const tall = camera.aspect < 0.8, k = Math.tan(THREE.MathUtils.degToRad(16)), d = tall ? Math.max(27 / (k * camera.aspect), 37 / k * 0.86) : Math.max(37.5 / (k * camera.aspect), 27 / k * 0.8);
  return { pos: tall ? new THREE.Vector3(d * 0.42, d * 0.9, 0) : new THREE.Vector3(0, d * 0.76, d * 0.65), tgt: new THREE.Vector3(0, 0, tall ? 0 : 1) };
}
async function fly(pos: THREE.Vector3, tgt: THREE.Vector3, d: number) {
  const p0 = camera.position.clone().sub(ctl.target), t0 = ctl.target.clone(), s0 = new THREE.Spherical().setFromVector3(p0), s1 = new THREE.Spherical().setFromVector3(pos.clone().sub(tgt)); ctl.enabled = false; follow = false;
  await play(calm ? 0.01 : d, u => { const e = ease(u); ctl.target.lerpVectors(t0, tgt, e); camera.position.setFromSpherical(new THREE.Spherical(lerp(s0.radius, s1.radius, e), lerp(s0.phi, s1.phi, e), angle(s0.theta, s1.theta, e))).add(ctl.target); });
  ctl.enabled = true;
}
const lookAt = (p: Piece) => p.root.position.clone().add(new THREE.Vector3(0, 1.2, 0));
const zoomK = () => (camera.aspect < 0.8 ? 1.3 : 1);
async function toPlayer(p: Piece, d = 1) {
  const t = lookAt(p), off = camera.position.clone().sub(ctl.target), s = new THREE.Spherical().setFromVector3(off);
  if (mapView || s.radius > 60) { s.theta = 0; s.phi = 0.86; } s.radius = feel.dz * zoomK(); s.phi = clamp(s.phi, 0.5, 1.12);
  setMap(false); await fly(new THREE.Vector3().setFromSpherical(s).add(t), t, d); focus.copy(t); follow = true;
}
function setMap(v: boolean) { mapView = v; $('bMap').setAttribute('aria-pressed', String(v)); }

// ───── 標籤 ─────
interface Lab { el: HTMLElement; p: THREE.Vector3; dy: number; tag?: boolean }
const labs: Lab[] = [], v = new THREE.Vector3();
function place(l: Lab) {
  v.copy(l.p).project(camera); const d = camera.position.distanceTo(l.p), out = v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.1;
  if (l.tag) { l.el.style.opacity = out || d < 7 ? '0' : '1'; if (out) return; }
  let x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight + l.dy;
  if (l.el.className.startsWith('way')) { const w = l.el.offsetWidth / 2 + 8; x = clamp(x, w, innerWidth - w); y = clamp(y, 90, innerHeight - 150); }
  l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
}

// ───── 遊戲狀態 ─────
const pieces: Piece[] = []; let party: Piece[] = [], cur = 0, busy = true, stepping = false, playing = false, gen = 0;
const die = makeDie(); die.visible = false;
const marks: THREE.Mesh[] = [], arrows = new THREE.Group();
const count = $('count'), cl: Lab = { el: count, p: new THREE.Vector3(), dy: 0 }; labs.push(cl);
const actor = () => party[cur];

function showCount(n: number | null) { count.hidden = n === null; if (n !== null) { count.firstElementChild!.textContent = String(n); count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop'); } }
function markEnds(ids: Iterable<number>) { let i = 0; for (const id of ids) { if (i >= marks.length) break; const m = marks[i++], t = tiles[id]; m.position.copy(t.pos).setY(tileTop(t) + 0.03); m.scale.setScalar(0.76); m.visible = true; } for (; i < marks.length; i++) marks[i].visible = false; }
/** 同格有多人時圍成一圈 */
function layout(center?: Piece) { // center：行走中的角色站正中，其他人讓開
  const by = new Map<number, Piece[]>(); for (const p of party) if (p !== center) by.set(p.tileId, [...(by.get(p.tileId) ?? []), p]);
  for (const [, g] of by) g.forEach((p, i) => { const a = (i / g.length) * 6.283 + 0.6, r = center?.tileId === p.tileId ? 1.25 : g.length > 1 ? 0.62 + g.length * 0.07 : 0; p.slot.set(Math.cos(a) * r, 0, Math.sin(a) * r); });
}
function settle(p: Piece) { const t = tiles[p.tileId]; return new THREE.Vector3(t.pos.x + p.slot.x, tileTop(t), t.pos.z + p.slot.z); }

function hud() {
  $('who').innerHTML = party.map((p, i) => `<div class="${i === cur ? 'on' : ''}" style="--c:${p.hero.css}"><img alt="" src="${faces[HEROES.indexOf(p.hero)]}"><span><b>${p.hero.name}</b><small>${tiles[p.tileId].place?.name ?? '途中'}</small></span></div>`).join('');
  const p = actor(); if (!p) return; const t = tiles[p.tileId], e = exits(t, p.prev);
  const [b, s] = $('info').children; b.textContent = `${p.hero.name}的回合`;
  if (e.length === 1) { const a = ahead(t.id, e[0].to); s.textContent = `前方${a.name}，${a.d} 格`; } else s.textContent = `前面有 ${e.length} 條路`;
  $<HTMLButtonElement>('flip').disabled = busy || t.links.length < 2; $<HTMLButtonElement>('roll').disabled = busy;
}
function aim(p: Piece, l: Link) { const q = l.path[3]; return Math.atan2(q.x - l.path[0].x, q.z - l.path[0].z); }

/** 岔路：地上箭頭加方向牌，滑鼠、觸控、數字鍵都可選 */
let pickWay: ((i: number) => void) | null = null;
function choose(p: Piece, opts: Link[], left: number): Promise<Link> {
  const here = tiles[p.tileId], made: Lab[] = [];
  opts.forEach((l, i) => {
    const q = l.path[Math.min(20, 9)], a = aim(p, l), d = new THREE.Vector3(q.x - here.pos.x, 0, q.z - here.pos.z).normalize();
    const m = new THREE.Mesh(arrowGeo, arrowMat); m.position.copy(here.pos).addScaledVector(d, 1.75).setY(Math.max(q.y, tileTop(here)) + 0.28); m.rotation.y = a; m.userData = { i, base: m.position.clone(), d }; m.castShadow = true; m.renderOrder = 2; const x = new THREE.Mesh(arrowGeo, arrowGhost); x.renderOrder = 1; m.add(x); arrows.add(m);
    const b = document.createElement('button'), info = ahead(here.id, l.to); b.className = 'way'; b.append(`往${info.name}`); const s = document.createElement('small'); s.textContent = `${i + 1} 號路，${info.d} 格`; b.append(s);
    b.onpointerenter = () => markEnds(reachable(tiles[l.to], here.id, left - 1)); b.onpointerleave = () => markEnds(reachable(here, p.prev, left)); b.onclick = () => pickWay?.(i);
    $('labels').append(b); const lab = { el: b, p: m.position.clone().addScaledVector(d, 1.5), dy: -8 }; labs.push(lab); made.push(lab);
  });
  return new Promise(ok => { pickWay = i => { if (!opts[i]) return; pickWay = null; arrows.clear(); for (const l of made) { l.el.remove(); labs.splice(labs.indexOf(l), 1); } snd.choose(); ok(opts[i]); }; });
}

async function step(p: Piece, l: Link, i: number) {
  const A = tiles[p.tileId], B = tiles[l.to], a0 = p.root.position.clone(), b0 = new THREE.Vector3(B.pos.x, tileTop(B), B.pos.z), sea = A.kind === 'sea' && B.kind === 'sea', hops = l.stair ? 4 : 1;
  const len = l.path.reduce((s, q, k) => (k ? s + q.distanceTo(l.path[k - 1]) : 0), 0), dur = (sea ? 0.72 : l.stair ? 0.24 * hops : 0.4 * Math.sqrt(clamp(len / 3.9, 0.7, 1.7))) / feel.sp, H = (l.stair ? 0.45 : 1.15) * feel.hp * 0.55;
  if (!sea) p.boat.visible = false; let last = 0;
  await play(dur, u => {
    const e = sea ? u : lerp(u, ease(u), l.stair ? 0 : 0.45), f = e * 20, k = Math.min(19, Math.floor(f)), g = f - k; v.lerpVectors(l.path[k], l.path[k + 1], g);
    const lift = Math.sin(Math.min(1, e * 4) * 1.5708); // 由偏位滑回路中心
    p.root.position.set(lerp(a0.x, v.x, lift), 0, lerp(a0.z, v.z, lift));
    const base = lerp(a0.y - l.path[0].y, b0.y - l.path[20].y, e) + v.y, h = (u * hops) % 1, n = Math.floor(u * hops);
    if (n !== last && n < hops) { last = n; snd.hop(i * 4 + n); }
    const arc = sea ? 0 : 4 * h * (1 - h) * H * (u >= 1 ? 0 : 1); p.root.position.y = base + arc;
    const d = l.path[Math.min(20, k + 2)], c = l.path[Math.max(0, k - 1)]; p.yaw = angle(p.yaw, Math.atan2(d.x - c.x, d.z - c.z), 0.3); p.turn.rotation.y = p.yaw;
    const st = sea ? 0 : Math.sin(h * 3.1416) * 0.015; p.body.scale.set(1 - st * 0.5, 1 + st, 1 - st * 0.5); p.body.rotation.x = sea ? 0 : Math.cos(h * 3.1416) * -0.09;
  });
  p.prev = A.id; p.tileId = B.id; p.root.position.copy(b0); p.body.rotation.x = 0;
  if (B.kind === 'sea') { if (!sea) snd.splash(); p.boat.visible = true; } else snd.hop(i * 2);
  void play(0.16 / feel.sp, u => { const q = Math.sin(u * 3.1416) * 0.025; p.body.scale.set(1 + q * 0.6, 1 - q, 1 + q * 0.6); });
}

async function rollDie(p: Piece) {
  const n = 1 + Math.floor(Math.random() * 6), at = p.root.position.clone(), from = at.clone().add(new THREE.Vector3(0, 1.2, 0)), to = at.clone().add(new THREE.Vector3(0, 3.75, 0));
  die.visible = true; const ax = new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize(); let k = 0;
  await play(0.95, u => { die.position.lerpVectors(from, to, 1 - Math.pow(1 - Math.min(1, u * 1.8), 3)); die.scale.setScalar(Math.min(1, u * 4) * 1.15); die.rotateOnWorldAxis(ax, 0.42 * (1.1 - u * 0.5)); if (u * 12 > k) { k++; snd.tick(); if (k % 4 === 0) ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); } });
  const q0 = die.quaternion.clone(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), q1 = dieFacing(n, camera.position.clone().sub(die.position), up);
  snd.dice(); await play(0.3, u => { die.quaternion.slerpQuaternions(q0, q1, ease(u)); die.scale.setScalar(1.15 + Math.sin(u * 3.1416) * 0.5); });
  await wait(0.5); return n;
}

async function turn() {
  if (busy || !playing) return; busy = true; const g = gen, p = actor(); hud();
  if (mapView || !follow) await toPlayer(p, 0.7);
  const n = await rollDie(p); markEnds(reachable(tiles[p.tileId], p.prev, n)); showCount(n);
  void play(0.2, u => die.scale.setScalar(1.15 * (1 - u))).then(() => { die.visible = false; });
  p.slot.set(0, 0, 0); layout(p); await wait(0.25);
  for (let left = n; left > 0; left--) {
    const opts = exits(tiles[p.tileId], p.prev); let l = opts[0];
    if (opts.length > 1) { stepping = false; l = await choose(p, opts, left); }
    if (g !== gen) return; stepping = true;
    const old = tiles[p.tileId]; await step(p, l, n - left); layout(p); showCount(left > 1 ? left - 1 : null); markEnds(left > 1 ? reachable(tiles[p.tileId], old.id, left - 1) : []);
    if (g !== gen) return; await wait(0.05 / feel.sp);
  }
  stepping = false; layout(); const t = tiles[p.tileId];
  if (t.place) { snd.arrive(); $('card').querySelector('h2')!.textContent = t.place.name; $('card').querySelector('p')!.textContent = t.place.note; $('card').classList.add('on'); hud(); await wait(2.3); $('card').classList.remove('on'); } else { snd.end(); await wait(0.55); }
  if (g !== gen) return; const many = party.length > 1; cur = (cur + 1) % party.length; hud(); if (many) await toPlayer(actor(), 0.95); if (g !== gen) return;
  busy = false; hud();
}
function flip() { if (busy || !playing) return; const p = actor(), t = tiles[p.tileId], L = t.links; if (L.length < 2) return; if (L.length === 2) p.prev = (p.prev === null ? L[0].to : L.find(l => l.to !== p.prev)!.to); else p.prev = p.prev === null ? L[0].to : null; snd.choose(); hud(); }

function begin(ids: number[], saved?: { t: number; v: number | null }[], c = 0) {
  gen++; playing = true; stepping = false; busy = true; cur = c; pickWay = null; arrows.clear(); markEnds([]); showCount(null); party = ids.map(i => pieces[i]);
  pieces.forEach(p => { p.root.visible = p.blob.visible = party.includes(p); }); party.forEach((p, i) => { p.tileId = saved?.[i]?.t ?? byKey.xiangyang.id; p.prev = saved ? saved[i].v : null; p.boat.visible = tiles[p.tileId].kind === 'sea'; });
  layout(); party.forEach(p => p.root.position.copy(settle(p))); $('start').classList.add('off'); $('tools').hidden = $('bar').hidden = false; hud();
  void toPlayer(actor(), 2).then(() => { busy = false; hud(); });
}

// ───── 介面 ─────
let arrowGeo: THREE.BufferGeometry, arrowMat: THREE.MeshStandardMaterial, arrowGhost: THREE.MeshBasicMaterial, faces: string[] = [];
$('roll').onclick = () => void turn(); $('flip').onclick = flip;
$('bMap').onclick = () => { if (mapView) { void toPlayer(actor(), 1); } else { const w = wide(); setMap(true); void fly(w.pos, w.tgt, 1.1); } };
$('bTune').onclick = e => { const t = $('tune'); t.hidden = !t.hidden; (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(!t.hidden)); };
$('bSnd').onclick = e => { setMuted(!muted); (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(!muted)); };
const setHq = (q: boolean) => { hq = q; renderer.toneMapping = q ? THREE.ACESFilmicToneMapping : THREE.CustomToneMapping; $('bHq').setAttribute('aria-pressed', String(q)); resize(); }; $('bHq').onclick = () => { auto = false; lite = false; setHq(!hq); }; let auto = true;
const tuneUi = () => { for (const k of ['sp', 'hp', 'dz'] as const) { $<HTMLInputElement>(k).value = String(feel[k]); $(k + 'O').textContent = k === 'dz' ? String(feel[k]) : `${feel[k].toFixed(1)} 倍`; } };
for (const k of ['sp', 'hp', 'dz'] as const) $(k).oninput = () => { feel[k] = +$<HTMLInputElement>(k).value; tuneUi(); save(); if (k === 'dz') { const o = camera.position.clone().sub(ctl.target).setLength(feel.dz * zoomK()); camera.position.copy(ctl.target).add(o); } };
const save = () => { try { localStorage.setItem('jy-feel', JSON.stringify(feel)); } catch { /* 無法儲存時照常運作 */ } };
try { const s = JSON.parse(localStorage.getItem('jy-feel') ?? '{}'); for (const k of ['sp', 'hp', 'dz'] as const) if (Number.isFinite(s[k])) feel[k] = s[k]; } catch { /* 用預設 */ }
$('reset').onclick = () => { Object.assign(feel, DEF); tuneUi(); save(); $('dz').dispatchEvent(new Event('input')); }; tuneUi();
addEventListener('keydown', e => {
  if (arena?.on) { if (/^(Digit|Numpad)[1-5]$/.test(e.code) && !e.repeat) void arena.cast(+e.code.slice(-1) - 1); return; }
  if (!playing || e.repeat || (e.target as HTMLElement).tagName === 'INPUT') return;
  if (e.code === 'Space' || e.code === 'Enter') { if ((e.target as HTMLElement).tagName === 'BUTTON' && (e.target as HTMLElement).id !== 'roll') return; e.preventDefault(); if (!busy) void turn(); }
  else if (/^(Digit|Numpad)[1-9]$/.test(e.code)) pickWay?.(+e.code.slice(-1) - 1); else if (e.code === 'KeyR') flip(); else if (e.code === 'KeyM') $('bMap').click();
});
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = [0, 0];
const hit = (e: PointerEvent) => { ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); ray.setFromCamera(ptr, camera); return ray.intersectObjects(arrows.children, false)[0]?.object; };
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => { if (pickWay && !arena?.on && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8) { const o = hit(e); if (o) pickWay(o.userData.i); } });
renderer.domElement.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') renderer.domElement.style.cursor = pickWay && !arena?.on && hit(e) ? 'pointer' : 'grab'; });
ctl.addEventListener('start', () => { if (mapView) return; });

function portraits() { // 用真模型拍頭像
  const s = new THREE.Scene(); s.environment = scene.environment; s.environmentIntensity = 0.38; const l = new THREE.DirectionalLight(0xfff0dc, 1.5); l.position.set(-3, 4, 3.4); const r = new THREE.DirectionalLight(0xa8c4ff, 0.9); r.position.set(4, 3, -3); s.add(r); s.add(l);
  const c = new THREE.PerspectiveCamera(10.6, 1, 0.1, 20); c.position.set(0.9, 2.4, 4.7); c.lookAt(0.01, 2.15, 0); const N = 300, rt = new THREE.WebGLRenderTarget(N, N, { samples: 4, colorSpace: THREE.SRGBColorSpace }); const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d')!;
  faces = pieces.map(p => { const q = p.chibi; c.fov = q ? 15.5 : 10.6; c.position.set(q ? 0.55 : 0.9, q ? 1.95 : 2.4, 4.7); c.lookAt(0.01, q ? 1.72 : 2.15, 0); c.updateProjectionMatrix(); const par = p.body.parent!, b = p.body; s.add(b); const xr = b.children.filter(o => o.name === 'xray'); xr.forEach(x => (x.visible = false)); renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s, c); const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px); const im = g.createImageData(N, N); for (let y = 0; y < N; y++) im.data.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4); g.putImageData(im, 0, 0); xr.forEach(x => (x.visible = true)); par.add(b); return cv.toDataURL('image/png'); });
  renderer.setRenderTarget(null); rt.dispose();
}

// ───── 分頁：大地圖／試招式 ─────
// 試招式有自己的場景和時間軸；切過去時大地圖整個暫停，切回來由原處繼續
let arena: Arena | undefined, worldMat: THREE.Material, away: { shown: THREE.Object3D[]; pos: THREE.Vector3; tgt: THREE.Vector3; ctl: boolean } | null = null;
function arenaUi() { const b = document.querySelectorAll<HTMLButtonElement>('#moves button'); b.forEach((x, i) => { x.disabled = !!arena?.busy; x.classList.toggle('on', !!arena?.busy && arena.last === i); }); $('oLoop').setAttribute('aria-pressed', String(!!arena?.loop)); }
/** 光暈本來會把透明度加回去，令墨線透到光效上；試招式內改為不動透明度 */
function inkSafe(on: boolean) { const m = (glow as unknown as { blendMaterial: THREE.Material }).blendMaterial; Object.assign(m, on ? { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } : { blending: THREE.AdditiveBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: null, blendDstAlpha: null }); }
function openTab(skill: boolean) {
  if (skill === !!arena?.on) return; $('tMap').setAttribute('aria-selected', String(!skill)); $('tSkill').setAttribute('aria-selected', String(skill)); document.body.classList.toggle('arena', skill);
  if (skill) {
    if (!arena) { arena = new Arena({ scene, camera, ctl, mat: worldMat, sun, hemi, glow, lite: phone, calm, changed: arenaUi, title: (a, b, c) => { const t = $('title'); t.style.setProperty('--c', c); t.children[0].textContent = a; t.children[1].textContent = b; t.style.animationDuration = `${1.7 / Math.max(0.5, arena!.speed)}s`; t.classList.remove('go'); void t.offsetWidth; t.classList.add('go'); } }); arena.warm(renderer); }
    away = { shown: scene.children.filter(o => o.visible && o !== arena!.grp && !(o as THREE.Light).isLight && o !== sun.target), pos: camera.position.clone(), tgt: ctl.target.clone(), ctl: ctl.enabled }; away.shown.forEach(o => (o.visible = false)); $('tools').hidden = false; ctl.minDistance = 6; ctl.maxDistance = 26; arena.ink(hq); inkSafe(true); arena.enter();
  } else if (away) { arena!.loop = false; arena!.leave(); inkSafe(false); ctl.maxDistance = 230; away.shown.forEach(o => (o.visible = true)); camera.position.copy(away.pos); ctl.target.copy(away.tgt); ctl.update(); ctl.enabled = away.ctl; away = null; $('tools').hidden = !playing; $('title').classList.remove('go'); }
  arenaUi(); renderer.shadowMap.needsUpdate = true;
}
$('tMap').onclick = () => openTab(false); $('tSkill').onclick = () => openTab(true);
$('moves').innerHTML = MOVES.map((m, i) => `<button data-i="${i}" style="--c:${m.css}" aria-label="${m.style}，${m.name}"><i>${m.seal}</i><span><b>${m.style}</b><small>${m.note}</small></span></button>`).join(''); $('moves').onclick = e => { const b = (e.target as HTMLElement).closest('button'); if (b) void arena?.cast(+b.dataset.i!); };
for (const [id, set] of [['oSpeed', (v: number) => { arena!.speed = v; }], ['oAmt', (v: number) => { arena!.amount = v; }]] as const) $(id).onclick = e => { const b = (e.target as HTMLElement).closest('button'); if (!b || !arena) return; set(+b.dataset.v!); $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); };
$('oCam').onclick = () => { if (!arena) return; arena.auto = !arena.auto; if (!arena.auto) { arena.stopCam(); ctl.enabled = true; } $('oCam').setAttribute('aria-pressed', String(arena.auto)); };
$('oLoop').onclick = () => { if (!arena) return; arena.loop = !arena.loop; arenaUi(); if (arena.loop && !arena.busy) void arena.cast(arena.last); };

// ───── 載入 ─────
let water: ReturnType<typeof buildWater>, fx: ReturnType<typeof buildFx>, tris = 0;
async function boot() {
  const bar = $('load').querySelector('i')!, prog = async (p: number) => { bar.style.setProperty('--p', `${p}%`); await next(); await next(); };
  await prog(6); const tex = groundTexture(phone ? 2048 : 4096); await prog(20); scene.add(buildLand(tex, phone), buildFrame()); water = buildWater(); scene.add(water.mesh); await prog(30);
  if (phone) Object.assign(DETAIL, { leaf: 0.4, rock: 0.6 }); const mat = worldMat = worldMaterial(phone), town = new THREE.Group(); scene.add(town); const jobs = landmarkJobs(mat, town); for (let i = 0; i < jobs.length; i++) { tris += jobs[i](); await prog(30 + (i + 1) * 5.5); }
  scene.add(buildTiles(), arrows, die); fx = buildFx(); scene.add(fx.grp);
  await loadHeroes(); for (let i = 0; i < HEROES.length; i++) { const p = makePiece(i, mat); pieces.push(p); scene.add(p.root, p.blob); } portraits(); pieces.forEach(p => { p.root.visible = p.blob.visible = false; }); await prog(92);
  const sh = new THREE.Shape(); sh.moveTo(0, 0.85); sh.lineTo(0.72, 0); sh.lineTo(0.3, 0); sh.lineTo(0.3, -0.6); sh.lineTo(-0.3, -0.6); sh.lineTo(-0.3, 0); sh.lineTo(-0.72, 0); sh.closePath();
  arrowGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }).rotateX(Math.PI / 2); arrowMat = new THREE.MeshStandardMaterial({ color: 0xe23a22, emissive: 0x7a1206, roughness: 0.35 }); arrowGhost = new THREE.MeshBasicMaterial({ color: 0xff5a3c, depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, opacity: 0.6 });
  const mm = new THREE.MeshBasicMaterial({ color: 0xffc93a, transparent: true, depthWrite: false, side: THREE.DoubleSide }), mg = new THREE.RingGeometry(0.98, 1.24, 40).rotateX(-Math.PI / 2);
  for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(mg, mm); (m as unknown as { isPoints: boolean }).isPoints = true; m.visible = false; marks.push(m); scene.add(m); }
  for (const t of tiles) if (t.place) { const el = document.createElement('div'); el.className = 'tag'; el.textContent = t.place.name; $('labels').prepend(el); labs.push({ el, p: t.pos.clone().setY(t.pos.y * 0.75 + t.place.h * 0.72 + 0.6), dy: 0, tag: true }); }
  $('pick').innerHTML = HEROES.map((h, i) => `<button aria-pressed="${i < 2}" data-i="${i}" style="--c:${h.css}"><img alt="" src="${faces[i]}"><b>${h.name}</b><small>${h.line}</small></button>`).join('');
  const sel = () => [...$('pick').querySelectorAll<HTMLElement>('[aria-pressed=true]')].map(b => +b.dataset.i!);
  $('pick').onclick = e => { const b = (e.target as HTMLElement).closest('button'); if (!b) return; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); $<HTMLButtonElement>('go').disabled = !sel().length; };
  $('go').onclick = () => { snd.arrive(); begin(sel()); };
  setHq(hq); const w = wide(); camera.position.copy(w.pos); ctl.target.copy(w.tgt); follow = false; renderer.shadowMap.needsUpdate = true;
  type Save = { ids: number[]; pos: { t: number; v: number | null }[]; cur: number }; const hot = (window as unknown as { claude?: { hot?: { data?: Save; snapshot?: (f: () => unknown) => void; ready?: (f: (d?: Save) => void) => void } } }).claude?.hot;
  hot?.snapshot?.(() => (playing ? { ids: party.map(p => pieces.indexOf(p)), pos: party.map(p => ({ t: p.tileId, v: p.prev })), cur } : {}));
  $('tabs').hidden = false; const start = (d?: Save) => { const ok = d?.ids?.length && d.pos?.every(q => tiles[q.t]); if (ok) begin(d!.ids, d!.pos, d!.cur); else $('start').hidden = false; }; hot?.ready ? hot.ready(start) : start(hot?.data);
  await prog(100); clock.getDelta(); renderer.setAnimationLoop(frame); setTimeout(() => $('load').classList.add('off'), 120);
}

// ───── 主迴圈 ─────
const clock = new THREE.Clock(); let T = 0, idle = 0, slow = 0, fN = 0, fT = 0, fake = 0;
function frame() {
  const raw = fake || clock.getDelta(), dt = Math.min(0.05, raw); T += dt;
  if (arena?.on) arena.tick(dt); else world(dt);
  fitShadow(); if (++idle % (hq ? 1 : lite ? 3 : (arena?.on ? arena.busy : busy && playing) ? 1 : 8) === 0) renderer.shadowMap.needsUpdate = true;
  if (air.uK.value !== +hq) { air.uK.value = +hq; fx.ink(hq); arena?.ink(hq); }
  if (hq) { fin.uniforms.amt.value = arena?.on ? 0.3 : mapView || !playing ? 0.75 : 1; composer.render(); } else renderer.render(scene, camera);
  if (arena?.on) arena.after(); else for (const l of labs) if (!l.el.hidden) place(l);
  watch(raw);
}
/** 大地圖每幀更新 */
function world(dt: number) {
  for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i]; a.t += dt; const u = Math.min(1, a.t / a.d); a.f(u); if (u >= 1) { anims.splice(anims.indexOf(a), 1); a.ok(); } }
  water.tick(T); fx.tick(T, calm ? 0 : dt, camera);
  const p = actor();
  for (const q of party) {
    const active = q === p, sea = tiles[q.tileId].kind === 'sea';
    if (!(active && stepping)) { const s = settle(q); q.root.position.x = lerp(q.root.position.x, s.x, 0.14); q.root.position.z = lerp(q.root.position.z, s.z, 0.14); q.root.position.y = lerp(q.root.position.y, s.y + (active && !busy ? Math.abs(Math.sin(T * 2.4)) * 0.05 : 0), 0.4); dir.copy(camera.position).sub(q.root.position); q.yaw = angle(q.yaw, Math.atan2(dir.x, dir.z), 0.07); q.turn.rotation.y = q.yaw; }
    if (sea) { q.turn.rotation.z = Math.sin(T * 1.7) * 0.035; } else q.turn.rotation.z = 0;
    const tl = tiles[q.tileId], gy = q.root.position.y - tileTop(tl); q.blob.position.set(q.root.position.x + 0.12, Math.min(q.root.position.y, Math.max(tileTop(tl), q.root.position.y - 1.2)) + 0.025, q.root.position.z - 0.08); (q.blob.material as THREE.MeshBasicMaterial).opacity = 0.55 * clamp(1 - Math.abs(gy) * 0.5, 0.15, 1);
  }
  if (p) { cl.p.copy(p.root.position); cl.p.y += 3.15; }
  if (follow && p) { v.copy(lookAt(p)); v.y = lerp(focus.y, tileTop(tiles[p.tileId]) + 1.2, 0.05); const k = 1 - Math.exp(-dt * 5.5), d = v.sub(focus).multiplyScalar(k); focus.add(d); ctl.target.add(d); camera.position.add(d); }
  if (!playing && !calm) { const s = Math.sin(T * 0.12) * 0.0011; camera.position.applyAxisAngle(THREE.Object3D.DEFAULT_UP, s); }
  for (const m of marks) if (m.visible) { (m.material as THREE.MeshBasicMaterial).opacity = 0.62 + Math.sin(T * 5) * 0.3; }
  for (const a of arrows.children) { const o = a.userData; a.position.copy(o.base).addScaledVector(o.d, Math.sin(T * 6) * 0.14); }
  if (ctl.enabled) ctl.update(); else camera.lookAt(ctl.target);
  { const d = camera.position.distanceTo(ctl.target); haze.near = d * 2; haze.far = d * 13; }
}
function watch(raw: number) {
  // 跑不動時自動轉為流暢畫質
  // 只在頁面真正在前台時計算；瀏覽器放到背景會自行限幀，不代表電腦跑不動。要連續兩次偏慢才降級
  if (auto && !lite && !fake && document.visibilityState === 'visible' && document.hasFocus() && raw < 0.5) {
    fN++; fT += raw;
    if (fT > 3) { slow = fN / fT < 28 ? slow + 1 : 0; fN = fT = 0; if (slow > 1) { slow = 0; if (hq) setHq(false); else { lite = true; resize(); } } }
  } else fN = fT = 0;
}
void boot();
if (import.meta.env.DEV) Object.assign(window, { jy: { openTab, get arena() { return arena; }, air, scene, camera, ctl, renderer, pieces, tiles, byKey, feel, die, turn, frame, anims, portraits, faces: () => faces, info: () => ({ tris, calls: renderer.info.render.calls, hq, dpr, lite, T }), at: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => { follow = false; camera.position.set(x, y, z); ctl.target.set(tx, ty, tz); }, way: (i: number) => pickWay?.(i), hq: (q: boolean) => { auto = false; setHq(q); }, run: async (sec: number) => { fake = 0.033; for (let i = 0; i < sec * 30; i++) { frame(); await null; await null; await null; } fake = 0; }, state: () => ({ busy, cur, playing, tile: actor()?.tileId, choosing: !!pickWay }) } });
