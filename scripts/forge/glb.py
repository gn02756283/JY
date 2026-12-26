import json,struct,io,numpy as np
from PIL import Image
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def load(p):
    b=open(p,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);B=b[28+n:]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0);c=NC[a['type']];return np.frombuffer(B,CT[a['componentType']],a['count']*c,o).reshape(-1,c)
    pr=j['meshes'][0]['primitives'][0];g={k:acc(i) for k,i in pr['attributes'].items()};g['I']=acc(pr['indices']).reshape(-1,3).astype(np.int64)
    T=[]
    for im in j.get('images',[]): v=j['bufferViews'][im['bufferView']];o=v.get('byteOffset',0);T.append(Image.open(io.BytesIO(B[o:o+v['byteLength']])))
    m=j['materials'][pr['material']];tx=lambda d:T[j['textures'][d['index']]['source']] if d else None;q=m['pbrMetallicRoughness']
    return g,dict(base=tx(q.get('baseColorTexture')),orm=tx(q.get('metallicRoughnessTexture')),normal=tx(m.get('normalTexture'))),m,j
