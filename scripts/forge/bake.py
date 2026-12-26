"""Q 版公仔：GLB（已減面）＋原圖 → 遊戲檔。python bake.py 模型.glb 原圖 輸出前綴 [高度公尺]
1 正面自動對位；2 正面可見處用原圖顏色；3 其餘位置把模型顏色校正到原圖色調；4 輸出單一貼圖。"""
import sys,os,gzip,struct,time;sys.path.insert(0,'work')
from glb import *
import torch,torch.nn.functional as TF
from scipy.ndimage import distance_transform_edt,map_coordinates,gaussian_filter as gf,label,binary_fill_holes,binary_erosion,binary_opening
from scipy.interpolate import RBFInterpolator
from scipy.cluster.vq import kmeans2
GLB,SRC,OUT=sys.argv[1:4];HT=float(sys.argv[4]) if len(sys.argv)>4 else 1.6;T0=time.time();t_=lambda s:print(s,round(time.time()-T0,1),'s',flush=True)
g,t,m,j=load('ComfyUI_windows_portable/ComfyUI/output/3d/'+GLB);P,U,N,I=g['POSITION'].astype(np.float64),g['TEXCOORD_0'],g['NORMAL'],g['I'];S=2048;T=np.asarray(t['base'].convert('RGB').resize((S,S),Image.LANCZOS)).astype(np.float32);print('點',len(P),'面',len(I))
im=Image.open(SRC).convert('RGB').resize((1152,1536),Image.LANCZOS);A=np.asarray(im).astype(np.float32);bg=np.stack([np.interp(np.arange(1152),[20,1131],[np.median(A[y,:40,c]),np.median(A[y,-40:,c])]) for y in range(0,1536,16) for c in range(3)]).reshape(96,3,1152).transpose(0,2,1).repeat(16,0)
df=A-bg;fg=(np.abs(df-df.mean(2,keepdims=True)).max(2)>9)|(np.abs(df).max(2)>58);fg=binary_opening(fg,iterations=2);lb,_=label(fg);fg=binary_fill_holes(lb==np.argmax(np.bincount(lb.ravel())[1:])+1);ys,xs=np.where(fg);print('原圖範圍',xs.min(),xs.max(),ys.min(),ys.max())
# 圖集每個像素對應的 3D 位置
uv=U*S-.5;pos=np.zeros((S,S,3),np.float32);nor=np.zeros((S,S,3),np.float32);has=np.zeros((S,S),bool)
for a,b,c in I:
    q=uv[[a,b,c]];x0,y0=np.floor(q.min(0)).astype(int);x1,y1=np.ceil(q.max(0)).astype(int);x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,S-1),min(y1,S-1);d=(q[1,0]-q[0,0])*(q[2,1]-q[0,1])-(q[2,0]-q[0,0])*(q[1,1]-q[0,1])
    if abs(d)<1e-9: continue
    X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));w1=((X-q[0,0])*(q[2,1]-q[0,1])-(q[2,0]-q[0,0])*(Y-q[0,1]))/d;w2=((q[1,0]-q[0,0])*(Y-q[0,1])-(X-q[0,0])*(q[1,1]-q[0,1]))/d;w0=1-w1-w2;k=(w0>-.02)&(w1>-.02)&(w2>-.02)
    if not k.any(): continue
    X,Y=X[k],Y[k];W=np.stack([w0[k],w1[k],w2[k]],1);pos[Y,X]=W@P[[a,b,c]];nor[Y,X]=W@N[[a,b,c]];has[Y,X]=True
nor/=np.linalg.norm(nor,axis=2,keepdims=True)+1e-9;t_('展開 覆蓋率 %.2f'%has.mean())
sc=(ys.max()-ys.min())/np.ptp(P[:,1]);cx=(xs.min()+xs.max())/2-(P[:,0].min()+P[:,0].max())/2*sc;top=P[:,1].max();to2=lambda p:np.stack([p[...,0]*sc+cx,(top-p[...,1])*sc+ys.min()],-1)
# 正面渲染（顏色＋深度）
p,n,c=pos[has],nor[has],T[has];D=to2(p);Z=np.full((1536,1152),-9.,np.float32);R=np.full((1536,1152,3),225.,np.float32);Tq=P[I];q2=to2(Tq);
def raster():
    for f in np.where(np.cross(Tq[:,1]-Tq[:,0],Tq[:,2]-Tq[:,0])[:,2]>0)[0]:
        q=q2[f];x0,y0=np.floor(q.min(0)).astype(int);x1,y1=np.ceil(q.max(0)).astype(int);d=(q[1,0]-q[0,0])*(q[2,1]-q[0,1])-(q[2,0]-q[0,0])*(q[1,1]-q[0,1])
        if abs(d)<1e-9 or x0<0 or y0<0 or x1>1151 or y1>1535: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));w1=((X-q[0,0])*(q[2,1]-q[0,1])-(q[2,0]-q[0,0])*(Y-q[0,1]))/d;w2=((q[1,0]-q[0,0])*(Y-q[0,1])-(X-q[0,0])*(q[1,1]-q[0,1]))/d;w0=1-w1-w2;k=(w0>-.01)&(w1>-.01)&(w2>-.01)
        if not k.any(): continue
        X,Y=X[k],Y[k];z=w0[k]*Tq[f,0,2]+w1[k]*Tq[f,1,2]+w2[k]*Tq[f,2,2];u=w0[k][:,None]*uv[I[f,0]]+w1[k][:,None]*uv[I[f,1]]+w2[k][:,None]*uv[I[f,2]];b=z>Z[Y,X];X,Y,z,u=X[b],Y[b],z[b],u[b];Z[Y,X]=z;R[Y,X]=T[np.clip(np.rint(u[:,1]).astype(int),0,S-1),np.clip(np.rint(u[:,0]).astype(int),0,S-1)]
raster();t_('正面渲染')
# 對位：邊緣圖局部比對，由粗到細
def edge(a):
    a=np.stack([gf(np.sqrt(np.clip(a[...,k],0,255)/255),1.2) for k in range(3)],-1);e=sum(np.hypot(*np.gradient(a[...,k])) for k in range(3));return np.minimum(e,.25)
E1,E2=edge(R),edge(np.where(fg[...,None],A,225.));warp=lambda d:d*1.
def match(E1,E2,w,h,r,step):
    a=torch.tensor(E1,dtype=torch.float32).cuda();b=torch.tensor(E2,dtype=torch.float32).cuda();out=[]
    for y in range(ys.min()-10,ys.max()+10,step):
        for x in range(xs.min()-10,xs.max()+10,step):
            if y-h-r<0 or x-h-r<0 or y+h+r>=1536 or x+h+r>=1152: continue
            p1=a[y-h:y+h,x-h:x+h]
            if p1.sum()<h*h*.012: continue
            o=w(np.array([[x,y]],float))[0];ox,oy=int(round(o[0])),int(round(o[1]))
            if oy-h-r<0 or ox-h-r<0 or oy+h+r>=1536 or ox+h+r>=1152: continue
            s=b[oy-h-r:oy+h+r+1,ox-h-r:ox+h+r+1][None,None];k=(p1-p1.mean());cc=TF.conv2d(s,k[None,None])[0,0];on=torch.ones_like(k)[None,None];mu=TF.conv2d(s,on)[0,0]/k.numel();va=TF.conv2d(s*s,on)[0,0]-mu*mu*k.numel();cc=cc/(torch.sqrt(va.clamp(min=1e-6))*k.norm());v,i=cc.flatten().max(0);iy,ix=divmod(int(i),cc.shape[1])
            if v>.45: out.append((x,y,ox+ix-r,oy+iy-r,float(v)))
    return np.array(out)
Wf=lambda d:d*1.
for h,r,step,sm in ((90,44,60,300),(48,18,36,60),(28,9,22,20)):
    M=match(E1,E2,Wf,h,r,step);d=M[:,2:4]-M[:,:2];dd=np.linalg.norm(M[:,None,:2]-M[None,:,:2],axis=2);med=np.stack([np.median(d[np.argsort(dd[i])[:9]],0) for i in range(len(M))]);k=np.linalg.norm(d-med,axis=1)<max(3,r*.25);M=M[k];f=RBFInterpolator(M[:,:2],M[:,2:4]-M[:,:2],smoothing=sm,kernel='thin_plate_spline',neighbors=60);Wf=lambda d,f=f:d+f(d);print('對位點',len(M),'平均移動',np.abs(M[:,2:4]-M[:,:2]).mean().round(1),'相似度',M[:,4].mean().round(2))
t_('對位')
ins=binary_erosion(fg,iterations=3);dist,ix=distance_transform_edt(~ins,return_indices=True);Af=A[ix[0],ix[1]];iv=np.concatenate([Wf(D[i:i+200000]) for i in range(0,len(D),200000)])
sa=lambda a,q:map_coordinates(a,[q[:,1],q[:,0]],order=1,mode='nearest');tg=np.stack([sa(Af[...,k],iv) for k in range(3)],1);st=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
from scipy.ndimage import maximum_filter
vis=p[:,2]>sa(Z,D)-.012;w=st(.18,.5,n[:,2])*vis*(1-st(2,6,sa(dist.astype(np.float32),iv)))
wi=np.zeros((S,S),np.float32);wi[has]=w;wi=np.minimum(wi,gf(wi,1.)/(gf(has*1.,1.)+1e-4)*1.0+.0);w=wi[has]
# 其餘位置：把模型顏色對應到原圖色調
tr=np.where((w>.95))[0];s=np.random.default_rng(0).choice(tr,60000);km,lab=kmeans2(c[s],24,minit='++',seed=2);cn=np.bincount(lab,minlength=24);ok=np.where(cn>80)[0];mt=np.stack([np.median(tg[s][lab==k],0) for k in ok]);km=km[ok];C=np.zeros_like(c)
for i in range(0,len(c),200000):
    q=c[i:i+200000];d2=((q[:,None]-km[None])**2).sum(2)/(2*13**2);e=np.exp(-(d2-d2.min(1,keepdims=True)));e/=e.sum(1,keepdims=True);C[i:i+200000]=e@mt+.6*(q-e@km)
o=T*0;o[has]=np.clip(C*(1-w[:,None])+tg*w[:,None],0,255);_,ix=distance_transform_edt(~has,return_indices=True);o=o[ix[0],ix[1]];tex=Image.fromarray(o.astype(np.uint8));tex.save(OUT+'.webp',quality=88,method=6);t_('貼圖')
# 打包（格式同 forge.py：單一部分，正面權重全為 1）
from scipy.spatial import cKDTree
orm=np.asarray(t['orm'].convert('RGB').resize((S,S)));ui=np.clip(np.rint(uv).astype(int),0,S-1);rg=np.clip(orm[ui[:,1],ui[:,0],1]/255.,.42,.85);k=HT/np.ptp(P[:,1]);pp=(P-[(P[:,0].min()+P[:,0].max())/2,P[:,1].min(),0])*k;ft=pp[:,1]<HT*.12;pp[:,0]-=(pp[ft,0].min()+pp[ft,0].max())/2;pp[:,2]-=(pp[ft,2].min()+pp[ft,2].max())/2
ce=pp[I].mean(1);q=((ce-ce.min(0))/np.ptp(ce,axis=0).max()*255).astype(np.int64);mo=sum(((q[:,a]>>b)&1)<<(3*b+a) for a in range(3) for b in range(8));F=I[np.argsort(mo)];_,fi=np.unique(F.ravel(),return_index=True);oo=F.ravel()[np.sort(fi)];mp=np.zeros(len(P),np.int64);mp[oo]=np.arange(len(oo));F=mp[F];nv=len(oo);assert nv<65536,nv
pl=lambda a:a.T.tobytes();pad=lambda b:b+b'\0'*(-len(b)%4);id=F.ravel();dl=np.diff(id,prepend=0)&65535
z=gzip.compress(struct.pack('<II',nv,F.size)+b''.join(pad(b) for b in (pl(np.round(pp[oo]*16000).astype('<i2')),dl.astype('<u2').tobytes(),pl((np.clip(U[oo],0,1)*65535).astype('<u2')),pl(np.round(N[oo]*127).astype(np.int8)),bytes([255])*(nv*3),bytes([255])*nv,(rg[oo]*255).astype(np.uint8).tobytes())),9);open(OUT+'.bin','wb').write(z)
print('範圍',pp.min(0).round(3),pp.max(0).round(3),'KB',[os.path.getsize(OUT+e)//1024 for e in('.bin','.webp')])
# 對位檢查圖：模型正面套上新貼圖／原圖／差異
T=np.asarray(tex).astype(np.float32);Z[:]=-9;R[:]=225;raster();chk=Image.new('RGB',(1152*3,1536));[chk.paste(Image.fromarray(np.clip(v,0,255).astype(np.uint8)),(i*1152,0)) for i,v in enumerate((R,A,np.abs(R-A)*1.5))];chk.resize((1728,768)).save(OUT+'-check.png');t_('完成')
