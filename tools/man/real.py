import bpy,math,glob,os,sys
from mathutils import Matrix,Vector,Quaternion
A='Rocketbox/Assets/Avatars/'
def reset():bpy.ops.wm.read_factory_settings(use_empty=True)
def tree(name):
    m=bpy.data.materials.new(name);m.use_nodes=True;return m,m.node_tree.nodes,m.node_tree.links
def material(n,slot):
    T=A+n+'/Textures/';f=lambda k:(glob.glob(T+f'{slot}_{k}*.tga') or [None])[0];m,N,L=tree(slot);b=N['Principled BSDF'];cf=f('color');head='head' in slot;op='opacity' in slot
    img=lambda p,cs:(lambda t:(setattr(t,'image',bpy.data.images.load(p,check_existing=True)),setattr(t.image.colorspace_settings,'name',cs),setattr(t,'interpolation','Cubic'),t)[-1])(N.new('ShaderNodeTexImage'))
    c=img(cf,'sRGB');L.new(c.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.62 if head else .88;b.inputs['Specular IOR Level'].default_value=.17 if head else .10
    nf=f('normal');sf=f('specular')
    if nf:t=img(nf,'Non-Color');k=N.new('ShaderNodeNormalMap');k.inputs['Strength'].default_value=1.0 if head else 1.25;L.new(t.outputs[0],k.inputs['Color']);L.new(k.outputs[0],b.inputs['Normal'])
    if sf:t=img(sf,'Non-Color');r=N.new('ShaderNodeMapRange');r.inputs['To Min'].default_value=.80 if head else .98;r.inputs['To Max'].default_value=.38 if head else .55;L.new(t.outputs[0],r.inputs[0]);L.new(r.outputs[0],b.inputs['Roughness'])
    if head:b.inputs['Subsurface Weight'].default_value=.25;b.inputs['Subsurface Radius'].default_value=(1,.35,.2);b.inputs['Subsurface Scale'].default_value=.0035
    if op:L.new(c.outputs[1],b.inputs['Alpha']);b.inputs['Roughness'].default_value=.6
    return m
class Man:
    def __init__(s,n,loc=(0,0,0),turn=0,sub=1):
        old=set(bpy.data.objects);bpy.ops.wm.fbx_import(filepath=f'{A}{n}/Export/{n}_facial.fbx');new=[o for o in bpy.data.objects if o not in old];s.arm=next(o for o in new if o.type=='ARMATURE');s.me=[o for o in new if o.type=='MESH'];s.n=n
        for o in s.me:
            for sl in o.material_slots:
                k=sl.material.name.split('.')[0]
                try:sl.material=material(n,k)
                except Exception as e:print('mat',k,e)
            if sub:
                m=o.modifiers.new('sub','SUBSURF');m.levels=0;m.render_levels=sub;m.uv_smooth='PRESERVE_BOUNDARIES'
        s.root=bpy.data.objects.new('root',None);bpy.context.collection.objects.link(s.root)
        for o in new:
            if o.parent is None:o.parent=s.root
        s.root.location=loc;s.root.rotation_euler=(0,0,math.radians(turn))
        if s.arm.animation_data:s.arm.animation_data_clear()
        bpy.context.view_layer.update()
    def b(s,k):return s.arm.pose.bones['Bip01 '+k]
    def turn(s,k,axis,deg):
        # turn a bone about its own joint, axis given in the person's own space: x to their left, y back, z up
        bpy.context.view_layer.update();p=s.b(k);I=s.arm.matrix_world.inverted();R=(s.root.matrix_world.to_3x3()@Vector(axis)).normalized();w=s.arm.matrix_world@p.matrix;h=w.to_translation();M=Matrix.Translation(h)@Matrix.Rotation(math.radians(deg),4,R)@Matrix.Translation(-h);p.matrix=I@M@w;bpy.context.view_layer.update()
    def pos(s,k,tail=False):bpy.context.view_layer.update();p=s.b(k);return s.arm.matrix_world@(p.tail if tail else p.head)
    def aim(s,k,child,to):
        # turn a bone so that its child joint points at a place
        a=s.pos(k);d=(s.pos(child)-a).normalized();t=(Vector(to)-a).normalized();q=d.rotation_difference(t);p=s.b(k);w=s.arm.matrix_world@p.matrix;M=Matrix.Translation(a)@q.to_matrix().to_4x4()@Matrix.Translation(-a);p.matrix=s.arm.matrix_world.inverted()@M@w;bpy.context.view_layer.update()
    def reach(s,side,target,pole):
        # two-bone arm: hand to the target, elbow towards the pole
        U,F,H=f'{side} UpperArm',f'{side} Forearm',f'{side} Hand';a,e,h=s.pos(U),s.pos(F),s.pos(H);l1=(e-a).length;l2=(h-e).length;t=Vector(target);d=t-a;L=min(d.length,(l1+l2)*.995);n=d.normalized();x=(l1*l1-l2*l2+L*L)/(2*L);y=math.sqrt(max(0,l1*l1-x*x));p=Vector(pole)-a;p=(p-n*p.dot(n)).normalized();s.aim(U,F,a+n*x+p*y);s.aim(F,H,a+n*L)
    def grip(s,side,deg,thumb=20):
        f=[s.pos(f'{side} Finger1'),s.pos(f'{side} Finger4'),s.pos(f'{side} Hand')];ax=(f[0]-f[1]).normalized();d=(s.pos(f'{side} Finger2')-f[2]).normalized();n=ax.cross(d);tm=s.pos(f'{side} Finger02')-f[2];sg=1 if n.dot(tm)>0 else -1;I=s.root.matrix_world.to_3x3().inverted()
        for i in range(1,5):
            for j in('','1','2'):s.turn(f'{side} Finger{i}{j}',I@(ax*sg),deg[i-1] if hasattr(deg,'__len__') else deg)
        for j in('1','2'):s.turn(f'{side} Finger0{j}',I@(ax*sg),thumb)
    def mood(s,**k):
        for o in s.me:
            if o.data.shape_keys:
                for a,v in k.items():
                    q=o.data.shape_keys.key_blocks.get(a)
                    if q:q.value=v
    def smile(s,v=.6,open_=.0):s.mood(AK_44_MouthSmileLeft=v,AK_45_MouthSmileRight=v,AK_07_CheekSquintLeft=v*.5,AK_08_CheekSquintRight=v*.5,AK_25_JawOpen=open_,AK_19_EyeSquintLeft=v*.25,AK_20_EyeSquintRight=v*.25)
    def rest(s):
        for q,g in(('L',1),('R',-1)):s.turn(f'{q} UpperArm',(0,1,0),g*48);s.turn(f'{q} Forearm',(1,0,0),-14);s.grip(q,16,8)
def light(loc,to,size,power,col=(1,1,1)):
    l=bpy.data.lights.new('a','AREA');l.energy=power;l.size=size;l.color=col;o=bpy.data.objects.new('a',l);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler();bpy.context.collection.objects.link(o)
def camera(loc,to,lens):
    c=bpy.data.cameras.new('c');c.lens=lens;o=bpy.data.objects.new('c',c);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler();bpy.context.collection.objects.link(o);bpy.context.scene.camera=o;return o
def world(c,k):
    w=bpy.data.worlds.new('w');bpy.context.scene.world=w;w.use_nodes=True;b=w.node_tree.nodes['Background'];b.inputs[0].default_value=(*c,1);b.inputs[1].default_value=k
def render(path,w,h,n=64,film=False,look='AgX - Medium High Contrast',ex=0):
    s=bpy.context.scene;s.render.engine='CYCLES';c=s.cycles;c.samples=n;c.use_denoising=True;c.denoising_prefilter='ACCURATE';c.pixel_filter_type='BLACKMAN_HARRIS';c.filter_width=1.0;c.max_bounces=6;c.transparent_max_bounces=16;c.adaptive_threshold=.01;s.render.resolution_x=w;s.render.resolution_y=h;s.render.film_transparent=film;s.view_settings.view_transform='AgX';s.view_settings.look=look;s.view_settings.exposure=ex;s.render.filepath=path;bpy.ops.render.render(write_still=True)
