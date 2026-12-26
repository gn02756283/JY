"""圖片 → 3D 模型（GLB）。用法：python img2glb.py 圖片 輸出名 [--res 1024] [--tris 700000] [--tex 2048] [--seed 42]"""
import argparse, json, os, sys, time, urllib.request, uuid, shutil
A = argparse.ArgumentParser(); A.add_argument('image'); A.add_argument('name'); A.add_argument('--res', type=int, default=1024); A.add_argument('--tris', type=int, default=700000)
A.add_argument('--tex', type=int, default=2048); A.add_argument('--seed', type=int, default=42); A.add_argument('--host', default='127.0.0.1:8188'); A.add_argument('--dry', action='store_true'); a = A.parse_args()
here = os.path.dirname(os.path.abspath(__file__)); wf = json.load(open(os.path.join(here, 'workflow.json'), encoding='utf8'))
N = {n['id']: n for n in wf['nodes']}; L = {l[0]: (l[1], l[2]) for l in wf['links']}
SKIP = {'Note', 'MarkdownNote'}; FORCE = {316: True}
def src(link):
    """跳過開關節點，直接接到選用的一邊"""
    n, s = L[link]; t = N[n]
    if t['type'] == 'ComfySwitchNode':
        i = {x['name']: x.get('link') for x in t['inputs']}; sw = i.get('switch'); on = FORCE[L[sw][0]] if sw is not None else t['widgets_values'][0]
        return src(i['on_true' if on else 'on_false'])
    if t['type'] in ('PreviewImage', 'MaskPreview'):  # 預覽節點原樣傳遞
        return src(next(x['link'] for x in t['inputs'] if x.get('link') is not None))
    return n, s
INFO = json.load(urllib.request.urlopen(f'http://{a.host}/object_info'))
def fill(d, spec, w, pre=''):
    """按節點定義的次序，把工作流程內的數值對應到參數名"""
    for k, v in {**spec.get('required', {}), **spec.get('optional', {})}.items():
        t = v[0]
        if not (isinstance(t, list) or t in ('INT', 'FLOAT', 'STRING', 'BOOLEAN', 'COMBO', 'COLOR', 'LOAD_3D', 'COMFY_DYNAMICCOMBO_V3')): continue
        if not w: return
        x = d[pre + k] = w.pop(0)
        if t == 'INT' and w and w[0] in ('fixed', 'randomize', 'increment', 'decrement'): w.pop(0)
        if t == 'COMFY_DYNAMICCOMBO_V3': fill(d, next(o['inputs'] for o in v[1]['options'] if o['key'] == x), w, pre + k + '.')
P = {}
def add(i):
    if str(i) in P: return
    n = N[i]; d = {}; P[str(i)] = {'class_type': n['type'], 'inputs': d}; fill(d, INFO[n['type']]['input'], list(n.get('widgets_values') or []))
    for x in n.get('inputs', []):
        if x.get('link') is not None: s, o = src(x['link']); add(s); d[x['name']] = [str(s), o]
add(322)
def setw(t, **k):
    for i, n in P.items():
        if n['class_type'] == t:
            for q, v in k.items():
                if q in n['inputs'] and not isinstance(n['inputs'][q], list): n['inputs'][q] = v
png = a.name + os.path.splitext(a.image)[1]; inp = os.path.join(here, 'ComfyUI_windows_portable', 'ComfyUI', 'input'); 
if not a.dry: shutil.copy(a.image, os.path.join(inp, png))
setw('LoadImage', image=png); setw('CLIPVisionLoader', clip_name='dino_v3_vit_l.safetensors'); setw('PrimitiveInt', value=a.tex); setw('KSampler', seed=a.seed); setw('Trellis2UpsampleStage', target_resolution=a.res); setw('DecimateMesh', target_face_count=a.tris); setw('Save3DAdvanced', filename_prefix='3d/' + a.name)
if a.dry: print(json.dumps(P, indent=0)); sys.exit()
def req(p, d=None): return json.load(urllib.request.urlopen(urllib.request.Request(f'http://{a.host}{p}', json.dumps(d).encode() if d else None, {'Content-Type': 'application/json'})))
try: r = req('/prompt', {'prompt': P, 'client_id': uuid.uuid4().hex})
except urllib.error.HTTPError as e: print(e.read().decode()[:4000]); sys.exit(1)
t = time.time()
while True:
    h = req('/history/' + r['prompt_id']).get(r['prompt_id'])
    if h: break
    time.sleep(1)
s = h['status']; print(s['status_str'], round(time.time() - t, 1), '秒')
for m in s['messages']:
    if m[0] == 'execution_error': print(m[1]['node_type'], m[1]['exception_message'][:1500])
print(json.dumps(h['outputs'])[:1500])
