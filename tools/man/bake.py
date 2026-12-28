# one real person -> the game's own small format: joints, skin on 21 bones, three materials (body, head, cut-out hair)
import sys,json,struct
from real import *
import numpy as np
from PIL import Image
n,out,tall=sys.argv[1],sys.argv[2],float(sys.argv[3])
O='/home/claude/khelaghor/models/man/';os.makedirs(O,exist_ok=True)
reset();m=Man(n,sub=0);D=(math.cos(math.radians(48)),0,-math.sin(math.radians(48)))
def way(k,child,d):p=m.pos(k);m.aim(k,child,p+Vector(d))
for q,g in(('L',1),('R',-1)):
    way(f'{q} UpperArm',f'{q} Forearm',(D[0]*g,0,D[2]));way(f'{q} Forearm',f'{q} Hand',(D[0]*g,0,D[2]));way(f'{q} Hand',f'{q} Finger2',(D[0]*g,-.10,D[2]));m.grip(q,[14,17,20,23],6)
    f=m.b(f'{q} Foot');w=(m.arm.matrix_world@f.matrix).to_quaternion();way(f'{q} Thigh',f'{q} Calf',(.012*g,0,-1));way(f'{q} Calf',f'{q} Foot',(.008*g,.015,-1));h=m.pos(f'{q} Foot');f.matrix=m.arm.matrix_world.inverted()@Matrix.LocRotScale(h,w,(m.arm.matrix_world@f.matrix).to_scale());bpy.context.view_layer.update()
m.smile(.45);m.mood(AU_12_LipCornerPuller=.3,AU_06_CheekRaiser=.25)
J=['Pelvis','Spine','Spine1','Neck','Head','L UpperArm','L Forearm','L Hand','R UpperArm','R Forearm','R Hand','L Thigh','L Calf','L Foot','R Thigh','R Calf','R Foot','LEye','REye','LEyeBlinkTop','REyeBlinkTop']
I={k:i for i,k in enumerate(J)};bone=lambda b:next((I[k] for k in b if k in I),4)
def up(b):
    l=[]
    while b:l.append(b.name.replace('Bip01 ',''));b=b.parent
    return l
MAP={b.name:(2 if b.name in('Bip01 Spine2',) or 'Clavicle' in b.name else bone(up(b))) for b in m.arm.data.bones}
P=lambda k:m.pos(k);conv=lambda v:np.array([v[0],v[2],-v[1]])
low={};files={}
for lod,ratio in(('hi',1),('lo',.64)):
    parts=[]
    for o in m.me:
        if ratio<1:
            d=o.modifiers.new('d','DECIMATE');d.ratio=ratio
            while o.modifiers[0]!=d:bpy.ops.object.modifier_move_to_index({'object':o},modifier='d',index=0) if 0 else o.modifiers.move(len(o.modifiers)-1,0)
        dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg);me=e.to_mesh();me.calc_loop_triangles();W=np.array(o.matrix_world);co=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',co);co=co.reshape(-1,3)@W[:3,:3].T+W[:3,3];nn=np.array([c.vector for c in me.corner_normals])@np.linalg.inv(W[:3,:3]);nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
        uv=np.empty(len(me.loops)*2);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2);gn=[g.name for g in o.vertex_groups];sk=[]
        for v in me.vertices:
            d=[0]*21
            for g in v.groups:
                k=MAP.get(gn[g.group])
                if k is not None:d[k]+=g.weight
            t=sorted(range(21),key=lambda k:-d[k])[:4];s=sum(d[k] for k in t) or 1;sk.append((t,[d[k]/s for k in t]) if s else ([0,0,0,0],[1,0,0,0]))
        for mi,sl in enumerate(o.material_slots):
            nm=sl.material.name;kind='cut' if 'opacity' in nm or 'opacity' in str([x.image.name for x in sl.material.node_tree.nodes if x.type=='TEX_IMAGE']) else 'head' if 'head' in str([x.image.name for x in sl.material.node_tree.nodes if x.type=='TEX_IMAGE']) else 'body';seen={};V=[];ix=[]
            for t in me.loop_triangles:
                if t.material_index!=mi:continue
                for l in t.loops:
                    vi=me.loops[l].vertex_index;key=(vi,round(uv[l][0]*4096),round(uv[l][1]*4096),*(round(x*12) for x in nn[l]))
                    if key not in seen:seen[key]=len(V);V.append((vi,l))
                    ix.append(seen[key])
            if V:parts.append(dict(k=kind,p=np.array([conv(co[a]) for a,_ in V]),n=np.array([conv(nn[b]) for _,b in V]),uv=np.array([uv[b] for _,b in V]),j=np.array([sk[a][0] for a,_ in V]),w=np.array([sk[a][1] for a,_ in V]),i=np.array(ix)))
        if ratio<1:pass
    files[lod]=parts
at=np.array([conv(P(k)) for k in J]);al=np.concatenate([p['p'] for p in files['hi']]);foot=al[:,1].min();s=tall/(al[:,1].max()-foot);bl=[conv(P(f'{q}EyeBlinkBottom')) for q in 'LR'];feet=al[al[:,1]<foot+.03]
fix=lambda a:(a-np.array([at[0][0],foot,0]))*s
z0=at[0][2];fix2=lambda a:(a-np.array([0,foot,z0]))*s
J2=fix2(at);shut=[float((at[19+i][1]-bl[i][1])*s) for i in(0,1)];sole=fix2(feet);H=8192
for lod,parts in files.items():
    head=[];blob=b''
    for p in parts:
        q=lambda a,t:a.astype(t).tobytes();pos=fix2(p['p']);b=q(np.round(pos*H),'<i2')+q(np.clip(np.round(p['uv']*32768),0,65535),'<u2')+q(p['i'],'<u2')+q(np.round(p['n']*127),'i1')+q(p['j'],'u1');w=np.floor(p['w']*255+.5);w[:,0]+=255-w.sum(1);b+=q(w,'u1');b+=b'\0'*(-len(b)%4);head.append(dict(k=p['k'],v=len(p['p']),f=len(p['i'])//3,o=len(blob)));blob+=b
    h=json.dumps(dict(at=[[round(float(x),4) for x in r] for r in J2],shut=shut,toe=round(float(sole[:,2].max()),3),heel=round(float(-sole[:,2].min()),3),parts=head),separators=(',',':')).encode();h+=b' '*(-(len(h)+4)%4);open(f'{O}{out}.{lod}.bin','wb').write(struct.pack('<I',len(h))+h+blob);print(out,lod,[(x['k'],x['v'],x['f']) for x in head],len(blob))
T=A+n+'/Textures/'
for k,sz in(('body',1024),('head',1024),('opacity',512)):
    f=sorted(glob.glob(T+f'*_{k}_color*.tga'))
    if not f:continue
    a=Image.open(f[0]);a=a.convert('RGBA' if k=='opacity' else 'RGB').resize((sz,sz),Image.LANCZOS);a.save(f"{O}{out}_{'cut' if k=='opacity' else k}.webp",quality=80,method=6,**({'exact':True} if k=='opacity' else {}))
