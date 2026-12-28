# /tmp/kid/<name>.npz -> models/kid/<name>.<hi|lo>.bin: one body in one piece (every point knows its colour and shade) and the face
import numpy as np,json,struct,os,sys
import fast_simplification as fs
from scipy.spatial import cKDTree
COL=['skin','hair','top','top2','bottom','shoes','white','dark','ribbon','ribbon2','metal','metal2','glass','strap'];os.chdir(os.path.dirname(os.path.abspath(__file__))+'/../..');os.makedirs('models/kid',exist_ok=True)
def four(w):
    j=np.argsort(-w,1)[:,:4];v=np.take_along_axis(w,j,1);v/=v.sum(1,keepdims=True);q=np.round(v*255).astype(int);q[:,0]+=255-q.sum(1);return j.astype(np.uint8),q.astype(np.uint8)
for n in sys.argv[1:] or ['boy','girl','cool','cute','grey','goth']:
    d=np.load(f'/tmp/kid/{n}.npz',allow_pickle=True)
    for lod,keep in(('hi',.70),('lo',.24)):
        out=dict(body=[],face=[])
        for p in d['parts']:
            v,t=p['v'].astype(np.float32),p['t'].astype(np.int32);k=keep if len(t)>500 else min(1,keep*1.5)
            if len(t)>120:v2,t2=fs.simplify(v,t,target_reduction=1-k,agg=3)
            else:v2,t2=v,t
            _,i=cKDTree(v).query(v2,k=3);dd,_=cKDTree(v).query(v2,k=3);w=1/(dd+1e-5);w/=w.sum(1,keepdims=True)
            nn=(p['n'][i]*w[...,None]).sum(1);nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9;ao=(p['ao'][i]*w).sum(1);wt=(p['w'][i]*w[...,None]).sum(1);sh=.10+.80*ao
            if p['c']=='hair':
                a=np.arctan2(v2[:,0],v2[:,2]+.012);h=np.clip(nn[:,1],0,1);ring=np.exp(-((v2[:,1]-1.355-.018*np.sin(a*9))/.030)**2)*np.clip(1-abs(nn[:,1]-.55)*1.6,0,1);sh=.05+.66*ao+.10*h+.30*ring
            out['face' if p['c']=='face' else 'body'].append((v2,nn,t2,COL.index(p['c']) if p['c']!='face' else 0,np.clip(sh,0,1),wt))
        H=dict(at=np.round(d['J'],4).tolist(),parts=[]);B=b''
        for k,l in out.items():
            V=np.concatenate([a[0] for a in l]);N=np.concatenate([a[1] for a in l]);o=0;T=[]
            for a in l:T.append(a[2]+o);o+=len(a[0])
            T=np.concatenate(T);C=np.concatenate([np.full(len(a[0]),a[3]) for a in l]);S=np.concatenate([a[4] for a in l]);j,w=four(np.concatenate([a[5] for a in l]));assert len(V)<65536
            q=np.round(V*8192).astype('<i2').tobytes()+T.astype('<u2').tobytes()
            if len(q)%2:q+=b'\0'
            q+=np.round(N*127).astype(np.int8).tobytes()+C.astype(np.uint8).tobytes()+np.round(S*255).astype(np.uint8).tobytes()+j.tobytes()+w.tobytes()
            q+=b'\0'*(-len(q)%4);H['parts'].append(dict(k=k,o=len(B),v=len(V),f=len(T)));B+=q
        h=json.dumps(H,separators=(',',':')).encode();h+=b' '*(-len(h)%4);open(f'models/kid/{n}.{lod}.bin','wb').write(struct.pack('<I',len(h))+h+B);print(n,lod,sum(p['f'] for p in H['parts']),'tris',(len(h)+len(B))//1000,'kB')
