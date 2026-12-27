import numpy as np, ctypes, math
from skimage.measure import marching_cubes
import fast_simplification as fs
L=ctypes.CDLL('./sdf.so');fp=np.ctypeslib.ndpointer(np.float32,flags='C')
L.run.argtypes=[fp,ctypes.c_long,fp,ctypes.c_int,fp]
v=lambda *a:np.array(a,float)
def rot(rx=0,ry=0,rz=0):
    cx,sx,cy,sy,cz,sz=map(float,(math.cos(rx),math.sin(rx),math.cos(ry),math.sin(ry),math.cos(rz),math.sin(rz)))
    return np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])
class S:
    def __init__(s,ops):s.o=ops
    def u(s,b,k=0):return S(s.o+b.o+[rec(10,k)])
    def cut(s,b,k=0):return S(s.o+b.o+[rec(11,k)])
    def both(s,b,k=0):return S(s.o+b.o+[rec(12,k)])
    def off(s,t):return S(s.o+[rec(13,t)])
    def shell(s,t):return S(s.o+[rec(14,t)])
    def fold(s,a,t,u):r=rec(15,a);r[2:5]=t;r[6:9]=u;return S(s.o+[r])
    def noise(s,a,f):r=rec(16,a);r[2]=f;return S(s.o+[r])
    def pleat(s,a,n,top,ramp):r=rec(17,a);r[2:5]=[n,top,ramp];return S(s.o+[r])
    def __call__(s,P):
        P=np.ascontiguousarray(P,np.float32);o=np.empty(len(P),np.float32);R=np.ascontiguousarray(np.stack(s.o),np.float32);L.run(P,len(P),R,len(R),o);return o
def rec(op,k=0):r=np.zeros(20);r[0]=op;r[1]=k;return r
def prim(op,c,R,p,s=1.,sc=None):
    r=rec(op);M=R.T.copy()
    if sc is not None:M=np.diag(1/np.array(sc,float))@M;s=min(sc)
    t=-M@np.array(c,float);r[2:6]=[*M[0],t[0]];r[6:10]=[*M[1],t[1]];r[10:14]=[*M[2],t[2]];r[14]=s;r[15:15+len(p)]=p;return S([r])
ell=lambda c,r,R=np.eye(3):prim(0,c,R,r)
def frame(d,up=(0,0,1)):   # y axis along d
    y=np.array(d,float);y/=np.linalg.norm(y);z=np.array(up,float);z-=y*(z@y)
    if np.linalg.norm(z)<1e-4:z=np.array([1.,0,0])-y*y[0]
    z/=np.linalg.norm(z);return np.stack([np.cross(y,z),y,z],1)
def cone(a,b,r1,r2,flat=1.,up=(0,0,1)):   # flat: thickness along up as a share of the width
    a,b=np.array(a,float),np.array(b,float);h=max(1e-5,np.linalg.norm(b-a));r2=min(max(r2,r1-h*.98),r1+h*.98)
    if flat==1:return prim(1,a,frame(b-a,up),[h,r1,r2])
    R=frame(b-a,up);return prim(1,a,R,[h,r1,r2],sc=(1,1,flat))
box=lambda c,h,e=0,R=np.eye(3):prim(2,c,R,[*h,e])
def plane(c,n):return prim(3,c,frame(n),[])     # solid below the plane, n points out
tor=lambda c,R,r,t,sc=None:prim(4,c,R,[r,t],sc=sc)
def un(l,k=0):
    r=l[0]
    for q in l[1:]:r=r.u(q,k)
    return r
def mir(f):return f(1).u(f(-1))
def mesh(s,lo,hi,h,tris=None,agg=4,ne=4e-4):
    lo,hi=np.array(lo,float),np.array(hi,float);n=np.ceil((hi-lo)/h).astype(int)+1;ax=[(lo[i]+np.arange(n[i])*h).astype(np.float32) for i in range(3)]
    g=np.empty(n,np.float32)
    for a in range(0,n[0],24):
        X=np.stack(np.meshgrid(ax[0][a:a+24],ax[1],ax[2],indexing='ij'),-1);g[a:a+24]=s(X.reshape(-1,3)).reshape(X.shape[:3])
    V,F,_,_=marching_cubes(g,0,spacing=(h,)*3);V=V+lo;F=F[:,::-1].copy()
    # drop tiny loose bits
    if tris and len(F)>tris:V,F=fs.simplify(V.astype(np.float32),F.astype(np.int32),target_count=int(tris),agg=agg)
    V=V.astype(np.float64);N=normal(s,V)
    # walk back on the surface
    for _ in range(2):V-=N*s(V)[:,None]*.8
    N=normal(s,V,ne);a,b,c=(V[F[:,i]] for i in range(3));fl=np.einsum('ij,ij->i',np.cross(b-a,c-a),N[F[:,0]]+N[F[:,1]]+N[F[:,2]])<0;
    if fl.mean()>.5:F=F[:,::-1].copy()
    return V,F.astype(np.int64),N
def normal(s,V,e=4e-4):
    N=np.stack([s(V+np.eye(3)[i]*e)-s(V-np.eye(3)[i]*e) for i in range(3)],1).astype(float);return N/np.maximum(1e-9,np.linalg.norm(N,axis=1))[:,None]
def ao(s,V,N,reach=.05,n=5):
    o=np.zeros(len(V));w=1.
    for i in range(1,n+1):d=reach*i/n;o+=w*np.maximum(0,d-s(V+N*d));w*=.62
    return np.clip(1-o/reach*.9,.25,1)
def bez(p,n):
    p=[np.array(q,float) for q in p];T=np.linspace(0,1,n)
    if len(p)==3:return [(1-t)**2*p[0]+2*t*(1-t)*p[1]+t*t*p[2] for t in T]
    return [(1-t)**3*p[0]+3*t*(1-t)**2*p[1]+3*t*t*(1-t)*p[2]+t**3*p[3] for t in T]
def lock(p,r,n=7,k=.004,flat=.55,out=None):  # a strand of hair along a curve; r: radii along it; out: what way is up from the head
    q=bez(p,n);R=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(r)),r);l=[]
    for i in range(n-1):
        m=(q[i]+q[i+1])/2;up=m-np.array(out if out is not None else HC);l.append(cone(q[i],q[i+1],R[i],R[i+1],flat,up))
    return un(l,k)
HC=v(0,1.51,-.012)
from scipy.interpolate import PchipInterpolator as PC, CubicSpline as CS
def tube(p,r,n=14,k=.002,flat=1.,up=(0,0,1)):   # smooth limb through points with given radii
    p=np.array(p,float);t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))];T=np.linspace(0,t[-1],n);q=PC(t,p)(T);R=PC(t,r)(T)
    return un([cone(q[i],q[i+1],R[i],R[i+1],flat,up) for i in range(n-1)],k)
