import * as THREE from 'three';

/** 由圖片生成的角色：網格＋正面投影貼圖。格式見 scripts/forge/forge.py 的 pack() */
export type Model = [THREE.BufferGeometry, THREE.Material][];
const bytes = (u: string) => Uint8Array.from(atob(u.slice(u.indexOf(',') + 1)), c => c.charCodeAt(0));

export async function loadModel(bin: string, tex: string[]): Promise<Model> {
  const buf = await new Response(new Blob([bytes(bin)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), dv = new DataView(buf), out: Model = []; let o = 0;
  for (const src of tex) {
    const n = dv.getUint32(o, true), m = dv.getUint32(o + 4, true); o += 8; const take = (b: number) => { const s = o; o += (b + 3) & ~3; return s; };
    const p = new Int16Array(buf, take(n * 6), n * 3), z = new Uint16Array(buf, take(m * 2), m), t = new Uint16Array(buf, take(n * 4), n * 2), nn = new Int8Array(buf, take(n * 3), n * 3), c = new Uint8Array(buf, take(n * 3), n * 3), w = new Uint8Array(buf, take(n), n), r = new Uint8Array(buf, take(n), n);
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3), U = new Float32Array(n * 2), W = new Float32Array(n * 2), I = new Uint32Array(m), k = new THREE.Color(); let last = 0;
    for (let i = 0; i < m; i++) I[i] = last = (last + z[i]) & 0xffff;
    for (let i = 0; i < n; i++) {
      for (let d = 0; d < 3; d++) { P[i * 3 + d] = p[d * n + i] / 16000; N[i * 3 + d] = nn[d * n + i] / 127; }
      k.setRGB(c[i] / 255, c[n + i] / 255, c[2 * n + i] / 255, THREE.SRGBColorSpace).toArray(K, i * 3); U[i * 2] = t[i] / 65535; U[i * 2 + 1] = t[n + i] / 65535; W[i * 2] = w[i] / 255; W[i * 2 + 1] = r[i] / 255;
    }
    const g = new THREE.BufferGeometry(); for (const [name, a, s] of [['position', P, 3], ['normal', N, 3], ['color', K, 3], ['uv', U, 2], ['aWR', W, 2]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, s)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const map = new THREE.Texture(await createImageBitmap(new Blob([bytes(src)], { type: 'image/webp' }))); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 8; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true;
    out.push([g, material(map)]);
  }
  return out;
}
/** 正面用貼圖；側面和背面用頂點色，再加細布紋。顏色已在 scripts/forge/paint.py 調到與地圖一致 */
function material(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aWR;varying vec2 vWR;varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWR=aWR;vO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWR;varying vec3 vO;').replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vWR.y;')
      .replace('#include <map_fragment>', `vec4 tx=texture2D(map,vMapUv);vec3 q=vO*520.;float fd=1.-smoothstep(.4,2.,length(fwidth(q)));float wv=(sin(q.x+q.z)*sin(q.y))*.5+.5;
      diffuseColor.rgb*=mix(vColor*mix(1.,.84+.26*wv,fd),tx.rgb,vWR.x);`);
  };
  return m;
}
