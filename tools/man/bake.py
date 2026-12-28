# one real person -> parts that fit every other person of the same sex: head, cut-out hair, top (with hands), bottom, shoes; and a map of skin and hair
import sys,json,struct
from isl import *
import cv2
n,out,sex,flags=sys.argv[1],sys.argv[2],sys.argv[3],(sys.argv+[''])[4]
O='models/man/';S=.958 if sex=='m' else .985
reset();m=Man(n,sub=0);o=m.me[0]
# masks need the resting shape: every triangle gets its part first
me=o.data;me.calc_loop_triangles();kindof={};raw={};FULL=[]
for mi,sl in enumerate(o.material_slots):
    im=str([x.image.name for x in sl.material.node_tree.nodes if x.type=='TEX_IMAGE']);kind='cut' if 'opacity' in im else 'head' if 'head' in im else 'body';fl,P,U,T,co=islands(o,mi);tl=[t.index for t in me.loop_triangles if t.material_index==mi]
    for k in range(fl.max()+1):
        q=fl==k;p=P[q];a,b=p.min(0),p.max(0);c=(a+b)/2
        if kind!='body':r=kind
        elif abs(c[0])>.46 and a[2]>.85:r='top'
        elif b[2]<1.03 and a[2]<.7:r='shoes' if b[2]<.17 or b[2]<.36 and a[2]<.13 and 'B' in flags else 'bottom'
        elif b[2]<.17:r='shoes'
        else:r='top'
        
        for i in np.where(q)[0]:kindof[tl[i]]=r
        if kind=='body' and abs(c[0])>.46 and a[2]>.85 and b[2]<1.2 and q.sum()>300:FULL.append(U[q])
    raw[kind]=(P,U)
hand=raw['body'][0]
D=(math.cos(math.radians(48)),0,-math.sin(math.radians(48)))
def way(k,child,d):p=m.pos(k);m.aim(k,child,p+Vector(d))
for q,g in(('L',1),('R',-1)):
    way(f'{q} UpperArm',f'{q} Forearm',(D[0]*g,0,D[2]));way(f'{q} Forearm',f'{q} Hand',(D[0]*g,0,D[2]));way(f'{q} Hand',f'{q} Finger2',(D[0]*g,-.10,D[2]));m.grip(q,[14,17,20,23],6)
    f=m.b(f'{q} Foot');w=(m.arm.matrix_world@f.matrix).to_quaternion();way(f'{q} Thigh',f'{q} Calf',(.012*g,0,-1));way(f'{q} Calf',f'{q} Foot',(.008*g,.015,-1));h=m.pos(f'{q} Foot');f.matrix=m.arm.matrix_world.inverted()@Matrix.LocRotScale(h,w,(m.arm.matrix_world@f.matrix).to_scale());bpy.context.view_layer.update()
m.smile(.5);m.mood(AU_12_LipCornerPuller=.32,AU_06_CheekRaiser=.12)
J=['Pelvis','Spine','Spine1','Neck','Head','L UpperArm','L Forearm','L Hand','R UpperArm','R Forearm','R Hand','L Thigh','L Calf','L Foot','R Thigh','R Calf','R Foot','LEye','REye','LEyeBlinkTop','REyeBlinkTop']
I={k:i for i,k in enumerate(J)}
def up(b):
    l=[]
    while b:l.append(b.name.replace('Bip01 ',''));b=b.parent
    return l
MAP={b.name:(2 if b.name=='Bip01 Spine2' or 'Clavicle' in b.name else next((I[k] for k in up(b) if k in I),4)) for b in m.arm.data.bones};conv=lambda v:np.array([v[0],v[2],-v[1]])
eye=[np.array(m.pos(k)) for k in('LEye','REye')];nose=np.array(m.pos('MNose'));jaw=np.array(m.pos('MBottomLip'));hz=m.pos('Head').z
def young(co):
    # a younger face on the same head: larger eyes, a smaller nose, a slimmer jaw
    c=co.copy()
    for e in eye:
        d=np.linalg.norm((co-e)*[1,.8,1.15],axis=1);w=np.clip(1-d/.034,0,1)**.8;w=np.minimum(w*1.5,1);c+=(co-e)*[1,0,1]*(.115*w)[:,None]
    d=np.linalg.norm((co-nose)*[1,1,.9],axis=1);w=np.clip(1-d/.030,0,1);c+=(co-nose)*[-.16,-.07,-.06]*w[:,None]
    z=co[:,2];low=np.clip((nose[2]+.004-z)/.055,0,1)*np.clip((z-(jaw[2]-.075))/.03,0,1)*np.clip((.03-co[:,1])/.03,0,1);c[:,0]*=1-.085*low;return c
files={};at=None
for lod,ratio in(('hi',1),('lo',.62)):
    if ratio<1:
        d=o.modifiers.new('d','DECIMATE');d.ratio=ratio;d.use_collapse_triangulate=True
        # the parts have to survive the simplification: they ride along as materials
        pass
    parts=[]
    if lod=='hi':
        base=[s.material for s in o.material_slots];names=['head','cut','top','bottom','shoes'];o.data.materials.clear()
        for k in names:o.data.materials.append(bpy.data.materials.new(k))
        P2=np.zeros(len(me.polygons),int)
        for t in me.loop_triangles:P2[t.polygon_index]=names.index(kindof[t.index])
        me.polygons.foreach_set('material_index',P2);me.update()
    dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg);mm=e.to_mesh();mm.calc_loop_triangles();W=np.array(o.matrix_world);co=np.empty(len(mm.vertices)*3);mm.vertices.foreach_get('co',co);co=co.reshape(-1,3)@W[:3,:3].T+W[:3,3];nn=np.array([c.vector for c in mm.corner_normals])@np.linalg.inv(W[:3,:3]);nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9;yc=young(co)
    uv=np.empty(len(mm.loops)*2);mm.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2);gn=[g.name for g in o.vertex_groups];sk=[]
    for v in mm.vertices:
        d=[0]*21
        for g in v.groups:
            k=MAP.get(gn[g.group])
            if k is not None:d[k]+=g.weight
        t=sorted(range(21),key=lambda k:-d[k])[:4];s=sum(d[k] for k in t);sk.append((t,[d[k]/s for k in t]) if s else ([0]*4,[1,0,0,0]))
    for mi,k in enumerate(names):
        seen={};V=[];ix=[]
        for t in mm.loop_triangles:
            if t.material_index!=mi:continue
            for l in t.loops:
                vi=mm.loops[l].vertex_index;key=(vi,round(uv[l][0]*4096),round(uv[l][1]*4096),*(round(x*12) for x in nn[l]))
                if key not in seen:seen[key]=len(V);V.append((vi,l))
                ix.append(seen[key])
        if not V:continue
        C=yc if k in('head','cut') else co;parts.append(dict(k=k,p=np.array([conv(C[a]) for a,_ in V]),n=np.array([conv(nn[b]) for _,b in V]),uv=np.array([uv[b] for _,b in V]),j=np.array([sk[a][0] for a,_ in V]),w=np.array([sk[a][1] for a,_ in V]),i=np.array(ix),src=np.array([a for a,_ in V])))
    files[lod]=parts
AT=np.array([conv(m.pos(k)) for k in J]);z0=AT[0][2];fix=lambda a:(a-np.array([0,0,z0]))*S
bl=[conv(m.pos(f'{q}EyeBlinkBottom')) for q in 'LR'];shut=[float((AT[19+i][1]-bl[i][1])*S*1.08) for i in(0,1)]
def waist(p):
    # trousers go on a little way up under any top
    pos=p['p'];top=pos[:,1].max();E={}
    F=p['i'].reshape(-1,3);key=[tuple(np.round(x,5)) for x in pos]
    for f in F:
        for a,b in((f[0],f[1]),(f[1],f[2]),(f[2],f[0])):
            q=(key[a],key[b]);E[q]=E.get(q,0)+1
    edge=[(a,b) for f in F for a,b in((f[0],f[1]),(f[1],f[2]),(f[2],f[0])) if (key[b],key[a]) not in E and min(pos[a][1],pos[b][1])>top-.16]
    n0=len(pos);ring={};add=[];tri=[]
    c=np.array([0,0,np.mean([pos[a][2] for a,_ in edge]) if edge else 0])
    def lift(i):
        if i not in ring:ring[i]=n0+len(add);q=pos[i].copy();q[0]=(q[0]-c[0])*.93+c[0];q[2]=(q[2]-c[2])*.93+c[2];q[1]=max(q[1],top)+.10;add.append((i,q))
        return ring[i]
    for a,b in edge:tri+=[b,a,lift(a),b,lift(a),lift(b)]
    if 'l' in flags:
        lo=pos[:,1].min();ring={};E2=[(a,b) for f in F for a,b in((f[0],f[1]),(f[1],f[2]),(f[2],f[0])) if (key[b],key[a]) not in E and max(pos[a][1],pos[b][1])<lo+.09]
        def drop(i):
            if i not in ring:
                ring[i]=n0+len(add);q=pos[i].copy();sg=1 if q[0]>0 else -1;cx=np.mean([pos[a][0] for a,_ in E2 if pos[a][0]*sg>0]);cz=np.mean([pos[a][2] for a,_ in E2 if pos[a][0]*sg>0]);q[0]=(q[0]-cx)*.86+cx;q[2]=(q[2]-cz)*.86+cz;q[1]=lo-.055;add.append((i,q))
            return ring[i]
        for a,b in E2:tri+=[b,a,drop(a),b,drop(a),drop(b)]
    if add:
        s=[i for i,_ in add];p['p']=np.r_[pos,[q for _,q in add]];uvn=p['uv'][s].copy();p['uv']=np.r_[p['uv'],uvn]
        for k in('n','j','w'):p[k]=np.r_[p[k],p[k][s]]
        p['i']=np.r_[p['i'],tri]
    return p
H=8192;meta={}
for lod,parts in files.items():
    head=[];blob=b''
    for p in parts:
        if p['k']=='bottom':p=waist(p)
        q=lambda a,t:a.astype(t).tobytes();pos=fix(p['p']);b=q(np.round(pos*H),'<i2')+q(np.clip(np.round(p['uv']*32768),0,65535),'<u2')+q(p['i'],'<u2')+q(np.round(p['n']*127),'i1')+q(p['j'],'u1');w=np.floor(p['w']*255+.5);w[:,0]+=255-w.sum(1);b+=q(w,'u1');b+=b'\0'*(-len(b)%4);head.append(dict(k=p['k'],v=len(p['p']),f=len(p['i'])//3,o=len(blob)));blob+=b
    tp=next(p for p in parts if p['k']=='top');body=fix(tp['p']);core=body[(abs(body[:,0])<.2)]
    sh=fix(next(p for p in parts if p['k']=='shoes')['p']);j=fix(AT)
    h=dict(at=[[round(float(x),4) for x in r] for r in j],shut=[round(x,5) for x in shut],hem=round(float(core[:,1].min()),3),toe=round(float(sh[sh[:,1]<.03][:,2].max()),3),heel=round(float(-sh[sh[:,1]<.03][:,2].min()),3),sole=round(float(sh[:,1].min()),4),parts=head)
    h=json.dumps(h,separators=(',',':')).encode();h+=b' '*(-(len(h)+4)%4);open(f'{O}{out}.{lod}.bin','wb').write(struct.pack('<I',len(h))+h+blob)
    print(out,lod,[(x['k'],x['f']) for x in head],len(blob))
# ---- pictures and maps
T=A+n+'/Textures/';pic=lambda k:(sorted(glob.glob(T+f'*_{k}_color*.tga')) or [None])[0]
def draw(P,U,val,size):
    g=np.zeros((size,size,val.shape[1]),np.float32)
    return g
b=np.asarray(Image.open(pic('body')).convert('RGB').resize((1024,1024),Image.LANCZOS)).astype(np.float32);lab=cv2.cvtColor(b.astype(np.uint8),cv2.COLOR_RGB2LAB).astype(np.float32);P,U=raw['body']
reg=np.zeros((1024,1024),np.uint8);hd=np.zeros((1024,1024),np.uint8)
for p,u in zip(P,U):
    q=np.round(u*[1024,-1024]+[0,1024]).astype(np.int32);x,y,z=abs(p[0]),p[1],p[2];c=0
    if x>.585 and z<1.03:cv2.fillPoly(hd,[q],1)
    if x>.565 and z>.8 and z<1.06:c=1
    elif 's' in flags and x>.2 and z>.85:c=1
    elif 'v' in flags and x<.2 and z>1.24:c=1
    elif 'l' in flags and z<.62:c=1
    if c:cv2.fillPoly(reg,[q],1)
hm=hd>0;ref=np.median(lab[hm],axis=0);dist=np.hypot(lab[...,1]-ref[1],lab[...,2]-ref[2]);sk=((dist<17)&(lab[...,0]>ref[0]-62)&(lab[...,0]<ref[0]+60)&(cv2.dilate(reg,np.ones((9,9)))>0)).astype(np.uint8);full=np.zeros((1024,1024),np.uint8)
for g in FULL:
    for u in g:cv2.fillPoly(full,[np.round(u*[1024,-1024]+[0,1024]).astype(np.int32)],1)
sk=np.maximum(sk,((cv2.dilate(full,np.ones((5,5)))>0)&((dist<34)|(cv2.dilate(hd,np.ones((3,3)))>0))).astype(np.uint8));sk=cv2.morphologyEx(sk,cv2.MORPH_CLOSE,np.ones((9,9)));sk=cv2.morphologyEx(sk,cv2.MORPH_OPEN,np.ones((5,5)));skin=cv2.GaussianBlur((sk*255).astype(np.uint8),(3,3),0)
Image.fromarray(b.astype(np.uint8)).save(f'{O}{out}_body.webp',quality=80,method=6)
hf=np.asarray(Image.open(pic('head')).convert('RGB').resize((1024,1024),Image.LANCZOS)).copy()
soft=cv2.bilateralFilter(hf,11,26,7);soft=cv2.bilateralFilter(soft,9,18,5);Yv,Xv=np.mgrid[0:1024,0:1024]/1024.
hl=cv2.cvtColor(hf,cv2.COLOR_RGB2LAB).astype(np.float32);cheek=hl[int(.37*1024):int(.40*1024),int(.40*1024):int(.44*1024)].reshape(-1,3);cr=np.median(np.r_[cheek,hl[int(.37*1024):int(.40*1024),int(.56*1024):int(.60*1024)].reshape(-1,3)],axis=0)
dark=np.clip((cr[0]-hl[...,0]-26)/34,0,1);face=np.exp(-(((Xv-.5)/.145)**4+((Yv-.34)/.115)**4));brow=np.exp(-((np.abs(np.abs(Xv-.5)-.065)/.055)**4+((Yv-.243)/.022)**4))
mouth=(Xv<.36)&(Yv>.56);hair=dark*(1-face)+dark*brow*face;hair[mouth]=0;hair[(Yv>.405)&(Yv<.80)&(Xv>.27)&(Xv<.73)]=0;hair=cv2.GaussianBlur(hair.astype(np.float32),(5,5),0);chrom=np.hypot(hl[...,1]-cr[1],hl[...,2]-cr[2]);blond=np.clip((chrom-9)/9,0,1)*(1-face)*(Yv<.30)*((hl[...,2]-cr[2])>2);
if 'y' in flags:hair=np.maximum(hair,cv2.GaussianBlur(blond.astype(np.float32),(9,9),0))
k=(np.clip(1-hair*2,0,1)*.62)[...,None];hf=(hf*(1-k)+soft*k);fl=cv2.GaussianBlur(hf.astype(np.float32),(0,0),34);fine=np.exp(-(((np.abs(Xv-.5)-.062)/.045)**4+((Yv-.265)/.034)**4))+np.exp(-(((Xv-.5)/.075)**4+((Yv-.405)/.022)**4))+np.exp(-(((Xv-.5)/.035)**4+((Yv-.355)/.014)**4));lift=np.clip(fl-hf,0,40)*(k/.62)*(.45*(1-np.clip(fine,0,1)))[...,None];hf=(hf+lift)*(1+.03*(k/.62));hf=np.clip(hf,0,255).astype(np.uint8);hf=np.where(mouth[...,None],hf,np.clip(hf*1.0,0,255)).astype(np.uint8)
Image.fromarray(hf).save(f'{O}{out}_head.webp',quality=84,method=6)
hs=np.clip(1-hair*1.6,0,1);hs[mouth]=0;eyes=np.exp(-((np.abs(np.abs(Xv-.5)-.062)/.03)**4+((Yv-.275)/.016)**4));hs*=1-eyes;blank=(hf.max(2)<14);hs[blank]=0
M=np.zeros((512,1024,3),np.uint8);z=lambda a:cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA);M[:,:512,0]=z(skin);M[:,512:,0]=z((hs*255).astype(np.uint8));M[:,512:,1]=z((np.clip(hair,0,1)*255).astype(np.uint8));Image.fromarray(M).save(f'{O}{out}_map.webp',lossless=True,method=6)
c=pic('opacity')
if c:Image.open(c).convert('RGBA').resize((512,512),Image.LANCZOS).save(f'{O}{out}_cut.webp',quality=80,method=6,exact=True)
f=lambda a:'#%02x%02x%02x'%tuple(int(v) for v in a)
bh=np.median(b[hm&(skin>200)],axis=0) if (hm&(skin>200)).any() else np.median(b[hm],axis=0);fh=np.median(hf[(hs>.9)&(face>.5)],axis=0);hh=np.median(hf[hair>.8],axis=0) if (hair>.8).any() else [40,30,25]
J=O+'tones.json';t=json.load(open(J)) if os.path.exists(J) else {};means={}
for part,col in(('top',1),('bottom',2),('shoes',3)):
    r=np.zeros((1024,1024),np.uint8)
    for (p,u),i in zip(zip(*raw['body']),[t.index for t in []] or range(len(raw['body'][0]))):pass
t[out]=dict(hand=f(bh),face=f(fh),hair=f(hh));json.dump(t,open(J,'w'),separators=(',',':'));print(t[out])
