import bpy,bmesh,math,numpy as np,cv2,sys
from mathutils import Vector
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name,col,rough,grain,coat=.25):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree;N=n.nodes;b=N['Principled BSDF'];b.inputs['Roughness'].default_value=rough;b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=.22
    t=N.new('ShaderNodeTexCoord');mp=N.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(3.2,3.2,.45);w=N.new('ShaderNodeTexNoise');w.inputs['Scale'].default_value=2.6;w.inputs['Detail'].default_value=6;w.inputs['Distortion'].default_value=1.2;r=N.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.3;r.color_ramp.elements[1].position=.72
    r.color_ramp.elements[0].color=(*[c*grain for c in col],1);r.color_ramp.elements[1].color=(*col,1)
    n.links.new(t.outputs['Object'],mp.inputs[0]);n.links.new(mp.outputs[0],w.inputs['Vector']);n.links.new(w.outputs['Fac'],r.inputs[0]);n.links.new(r.outputs[0],b.inputs['Base Color']);return m
def smooth(o,lv=2,ang=None):
    for p in o.data.polygons:p.use_smooth=True
    return o
def curve(pts,k=10):          # smooth between points; a repeated point makes a corner
    out=[];seg=[[]]
    for i,p in enumerate(pts):
        seg[-1].append(p)
        if i+1<len(pts) and pts[i+1]==p:seg.append([])
    for s in seg:
        n=len(s)
        if n<3:out+=s;continue
        P=np.array([(2*s[0][0]-s[1][0],2*s[0][1]-s[1][1])]+s+[(2*s[-1][0]-s[-2][0],2*s[-1][1]-s[-2][1])])
        for i in range(1,n):
            for u in np.linspace(0,1,k,endpoint=False):
                a,b,c,d=P[i-1:i+3];out.append(tuple(.5*((2*b)+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u**3)))
        out.append(s[-1])
    return [(max(0,r),z) for r,z in out]
def lathe(pts,m,name='p',n=72):
    pts=curve(pts);bm=bmesh.new();rings=[]
    for r,z in pts:rings.append([bm.verts.new((r*math.cos(2*math.pi*i/n),r*math.sin(2*math.pi*i/n),z)) for i in range(n)] if r>1e-4 else [bm.verts.new((0,0,z))])
    for a,b in zip(rings,rings[1:]):
        for i in range(n):
            q=[a[i%len(a)],a[(i+1)%len(a)],b[(i+1)%len(b)],b[i%len(b)]];q=list(dict.fromkeys(q))
            if len(q)>2:
                try:bm.faces.new(q)
                except ValueError:pass
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    me=bpy.data.meshes.new(name);bm.to_mesh(me);o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);me.materials.append(m)
    for p in me.polygons:p.use_smooth=True
    e=o.modifiers.new('e','EDGE_SPLIT');e.split_angle=math.radians(50);return o
def cut(o,shape):
    b=o.modifiers.new('b','BOOLEAN');b.operation='DIFFERENCE';b.object=shape;b.solver='EXACT';o.modifiers.move(len(o.modifiers)-1,0);shape.hide_render=True
def box(x,y,z,sx,sy,sz,rot=(0,0,0),m=None,bev=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z),rotation=rot);o=bpy.context.object;o.scale=(sx,sy,sz);bpy.ops.object.transform_apply(location=False,rotation=False)
    if m:o.data.materials.append(m)
    if bev:v=o.modifiers.new('v','BEVEL');v.width=bev;v.segments=4;[setattr(p,'use_smooth',True) for p in o.data.polygons]
    return o
def base(R,h=0):      # the foot, the same family for every piece
    return [(0,0),(R*.97,0),(R*.97,0),(R,.06),(R,.2),(R*.95,.27),(R*.95,.27),(R*.88,.29),(R*.88,.29),(R*.9,.36),(R*.8,.52),(R*.66,.62)]
def join(l):return l
def pawn(m):return [lathe(base(.8)+[(.36,.95),(.27,1.45),(.27,1.62),(.27,1.62),(.5,1.68),(.52,1.75),(.44,1.82),(.44,1.82),(.28,1.86),(.28,1.86),(.42,1.98),(.5,2.22),(.42,2.5),(.22,2.67),(0,2.72)],m)]
def rook(m):
    o=lathe(base(.92)+[(.58,.95),(.5,1.5),(.5,1.9),(.5,1.9),(.68,1.97),(.7,2.04),(.62,2.12),(.62,2.12),(.62,2.2),(.7,2.34),(.7,2.34),(.72,2.36),(.72,2.86),(.68,2.9),(.68,2.9),(.52,2.9),(.52,2.9),(.5,2.6),(.5,2.6),(0,2.56)],m)
    for i in range(3):cut(o,box(0,0,2.85,2.2,.2,.42,(0,0,math.pi*i/3+.26)))
    return [o]
def bishop(m):
    o=lathe(base(.88)+[(.42,1.05),(.29,1.75),(.28,2.1),(.28,2.1),(.56,2.17),(.58,2.24),(.48,2.32),(.48,2.32),(.3,2.36),(.3,2.36),(.44,2.52),(.52,2.8),(.45,3.12),(.27,3.4),(.12,3.55),(.12,3.55),(.1,3.57),(.17,3.66),(.12,3.77),(0,3.8)],m)
    cut(o,box(.34,-.2,3.18,.8,2,.085,(0,math.radians(-52),math.radians(28))));return [o]
def queen(m):
    o=lathe(base(.98)+[(.5,1.1),(.33,1.95),(.32,2.45),(.32,2.45),(.62,2.52),(.65,2.6),(.54,2.68),(.54,2.68),(.38,2.72),(.4,2.84),(.4,2.84),(.4,2.86),(.47,3.12),(.76,3.66),(.79,3.76),(.79,3.76),(.64,3.74),(.64,3.74),(.44,3.64),(.3,3.82),(.12,3.93),(.12,3.93),(.1,3.95),(.18,4.05),(.12,4.17),(0,4.2)],m)
    for i in range(8):
        a=2*math.pi*(i+.5)/8;bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=.2,location=(.8*math.cos(a),.8*math.sin(a),3.88));s=bpy.context.object;cut(o,s)
    return [o]
def king(m):
    o=lathe(base(1.0)+[(.54,1.15),(.36,2.05),(.35,2.6),(.35,2.6),(.66,2.67),(.69,2.75),(.57,2.84),(.57,2.84),(.4,2.88),(.42,3.0),(.42,3.0),(.44,3.02),(.5,3.4),(.64,3.86),(.64,3.86),(.62,3.92),(.4,4.05),(.14,4.12),(.14,4.12),(.12,4.16),(0,4.18)],m)
    return [o,box(0,0,4.5,.21,.17,.8,m=m,bev=.05),box(0,0,4.6,.66,.15,.21,m=m,bev=.05)]
def knight(m):
    # the head: its outline from the side, puffed up from the distance to the edge, with a mane, an eye, a nostril and a mouth cut in
    P=[(.62,.62),(.66,1.0),(.5,1.42),(.28,1.78),(.2,2.02),(.3,2.12),(.55,2.06),(.86,1.98),(1.06,2.02),(1.17,2.2),(1.14,2.4),(1.0,2.56),(.74,2.78),(.5,2.98),(.34,3.12),(.3,3.36),(.2,3.5),(.1,3.36),(.02,3.2),(-.24,3.12),(-.52,2.86),(-.72,2.46),(-.8,2.0),(-.78,1.5),(-.7,1.02),(-.64,.62)]
    pts=np.array([curve([(x+5,z) for x,z in P+[P[0]]][:],14)]).reshape(-1,2);pts[:,0]-=5
    S=130;X0,Z0=-1,.5;W,H=300,410;im=np.zeros((H,W),np.uint8);q=np.round((pts-[X0,Z0])*S*8).astype(np.int32);cv2.fillPoly(im,[q],255,cv2.LINE_AA,3);im=(im>127).astype(np.uint8);D=cv2.distanceTransform(im,cv2.DIST_L2,5)/S
    X,Z=np.meshgrid(np.arange(W)/S+X0,np.arange(H)/S+Z0)
    t=np.sqrt(np.clip(1-(1-np.clip(D/.34,0,1))**2,0,1));full=np.interp(Z,[.5,1.0,1.7,2.3,2.8,3.15,3.5],[.6,.5,.4,.36,.33,.25,.13]);muz=np.clip((X-.45)/.6,0,1);full=full*(1-.3*muz);T=t*full
    def dent(x,z,r,d,sx=1,sz=1):
        nonlocal T;T-=d*np.exp(-(((X-x)/sx)**2+((Z-z)/sz)**2)/(r*r))*(t>.2)
    mane=np.clip(((-.30+.12*np.sin((Z-.6)*1.2))-X)/.06,0,1)*np.clip((Z-1.0)/.2,0,1);T+=mane*(.04+.06*np.sin((Z*1.0+X*1.3)*17))*t          # locks of the mane
    dent(-.27,2.2,.05,.05,1,16);dent(.42,2.62,.13,.07,1.4,1);T+=.075*np.exp(-(((X-.42)/1.25)**2+(Z-2.62)**2)/.0055)*(t>.2);dent(.47,2.62,.03,.09);dent(.42,2.755,.05,.05,2.4,.6);dent(1.04,2.33,.055,.12,1.3,.9);u=np.clip((X-.72)/.4,0,1);T-=.10*np.exp(-((Z-(2.12+.05*u))/.022)**2)*(X>.7)*(t>.15);dent(.14,2.3,.3,.045,.6,1);dent(.1,3.3,.05,.04,.8,2)
    T=cv2.GaussianBlur(np.maximum(T,0),(0,0),1.6)*im
    st=3;ii=im[::st,::st];bm=bmesh.new();V={}
    er=cv2.erode(ii,np.ones((3,3)),iterations=1)
    for sgn in(1,-1):
        for r in range(ii.shape[0]):
            for c in range(ii.shape[1]):
                if ii[r,c]:
                    if not er[r,c]:
                        if (0,r,c) not in V:V[(0,r,c)]=bm.verts.new((X[r*st,c*st],0,Z[r*st,c*st]))
                    else:V[(sgn,r,c)]=bm.verts.new((X[r*st,c*st],sgn*T[r*st,c*st],Z[r*st,c*st]))
        g=lambda r,c:V.get((sgn,r,c)) or V.get((0,r,c))
        for r in range(ii.shape[0]-1):
            for c in range(ii.shape[1]-1):
                q=[v for v in(g(r,c),g(r,c+1),g(r+1,c+1),g(r+1,c)) if v]
                if len(q)>2:
                    try:bm.faces.new(q if sgn<0 else q[::-1])
                    except ValueError:pass
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);me=bpy.data.meshes.new('kn');bm.to_mesh(me);o=bpy.data.objects.new('kn',me);bpy.context.collection.objects.link(o);me.materials.append(m)
    for p in me.polygons:p.use_smooth=True
    s=o.modifiers.new('s','SMOOTH');s.iterations=16;s.factor=.5;v=o.modifiers.new('d','SUBSURF');v.levels=v.render_levels=1
    return [lathe([(0,0),(.95,0),(.95,0),(.98,.06),(.98,.2),(.93,.27),(.93,.27),(.86,.29),(.86,.29),(.88,.36),(.84,.5),(.76,.6),(.76,.6),(.78,.64),(.7,.72),(0,.76)],m),o]
MAKE=dict(p=pawn,n=knight,b=bishop,r=rook,q=queen,k=king)
def put(l,x,y,rot=0,s=1):
    e=bpy.data.objects.new('e',None);bpy.context.collection.objects.link(e)
    for o in l:
        o.parent=e
        for m in o.modifiers:
            if m.type=='BOOLEAN':m.object.parent=e
    e.location=(x,y,0);e.rotation_euler=(0,0,rot);e.scale=(s,s,s);return e
def light(kind,loc,power,size,at=(0,0,1.6),col=(1,1,1)):
    d=bpy.data.lights.new('l','AREA');d.energy=power;d.size=size;d.color=col;o=bpy.data.objects.new('l',d);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler();return o
def world(v,col=(1,1,1)):
    w=bpy.data.worlds.new('w');bpy.context.scene.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(*col,1);w.node_tree.nodes['Background'].inputs[1].default_value=v
def camera(loc,at,ortho=None,lens=50):
    d=bpy.data.cameras.new('c');o=bpy.data.objects.new('c',d);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler();bpy.context.scene.camera=o
    if ortho:d.type='ORTHO';d.ortho_scale=ortho
    else:d.lens=lens
    return o
def shoot(path,w,h,spp=48,alpha=True):
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=spp;s.cycles.use_denoising=True;s.render.resolution_x=w;s.render.resolution_y=h;s.render.film_transparent=alpha;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA' if alpha else 'RGB';s.view_settings.view_transform='Standard';s.render.filepath=path;bpy.ops.render.render(write_still=True)
WHITE=((.80,.60,.36),.36,.80);BLACK=((.050,.026,.017),.34,.45)
