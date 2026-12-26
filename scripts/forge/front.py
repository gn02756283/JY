"""正面渲染（點雲 z-buffer），用來對位"""
import sys;sys.path.insert(0,'work')
from glb import *
def sample(g,base,dens):
    P,U,N,I=g['POSITION'],g['TEXCOORD_0'],g['NORMAL'],g['I'];a,b,c=P[I[:,0]],P[I[:,1]],P[I[:,2]];ar=np.linalg.norm(np.cross(b-a,c-a),axis=1)/2;n=np.ceil(ar*dens).astype(int)+1;t=np.repeat(np.arange(len(I)),n);r=np.random.default_rng(1).random((len(t),2));f=r.sum(1)>1;r[f]=1-r[f];w=np.stack([1-r.sum(1),r[:,0],r[:,1]],1)
    q=lambda A:(A[I[t]]*w[...,None]).sum(1)
    p,u,nn=q(P),q(U),q(N);T=np.asarray(base.convert('RGB'));h,wd=T.shape[:2];return p,nn,T[np.clip((u[:,1]*h).astype(int),0,h-1),np.clip((u[:,0]*wd).astype(int),0,wd-1)]
def front(p,c,H,box):
    x0,y0,s=box;x=((p[:,0]-x0)*s).astype(int);y=((y0-p[:,1])*s).astype(int);W=H[1];ok=(x>=0)&(x<W)&(y>=0)&(y<H[0]);x,y,z,c=x[ok],y[ok],p[ok,2],c[ok];o=np.argsort(z);im=np.full((*H,3),200,np.uint8);d=np.full(H,-9.);im[y[o],x[o]]=c[o];d[y[o],x[o]]=z[o];return im,d
def mask(im):
    a=np.asarray(im.convert('RGB')).astype(float);bg=np.median(np.concatenate([a[:, :12],a[:, -12:]],1),1)[:,None];return (np.abs(a-bg).max(2)>28)
