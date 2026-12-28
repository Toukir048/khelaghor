import sys
from real import *
import numpy as np
from PIL import Image,ImageDraw
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as cc
def islands(o,mi):
    me=o.data;me.calc_loop_triangles();W=np.array(o.matrix_world);co=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',co);co=co.reshape(-1,3)@W[:3,:3].T+W[:3,3];uv=np.empty(len(me.loops)*2);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2)
    T=[(t.vertices[:],t.loops[:]) for t in me.loop_triangles if t.material_index==mi];ids={};F=[]
    for v,l in T:F.append([ids.setdefault((a,round(uv[b][0]*2048),round(uv[b][1]*2048)),len(ids)) for a,b in zip(v,l)])
    F=np.array(F);n=len(ids);k,lab=cc(coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),shape=(n,n)),directed=False);fl=lab[F[:,0]];P=np.array([co[list(v)].mean(0) for v,_ in T]);U=np.array([[uv[b] for b in l] for _,l in T]);return fl,P,U,T,co
if __name__=='__main__':
    ims=[]
    for n in sys.argv[1:]:
        reset();m=Man(n,sub=0);o=m.me[0]
        for mi,sl in enumerate(o.material_slots):
            im=[x.image for x in sl.material.node_tree.nodes if x.type=='TEX_IMAGE'];
            if 'body' not in str([i.name for i in im]):continue
            fl,P,U,T,co=islands(o,mi);t=Image.open([bpy.path.abspath(i.filepath) for i in im if 'color' in i.name][0]).convert('RGB').resize((700,700));d=ImageDraw.Draw(t);print(n)
            for k in range(fl.max()+1):
                q=fl==k;c=q.sum()
                if c<16:continue
                a,b=P[q].min(0),P[q].max(0);u=U[q].reshape(-1,2).mean(0);print('  ',k,c,'x',a[0].round(2),b[0].round(2),'z',a[2].round(2),b[2].round(2));d.text((u[0]*700,(1-u[1])*700),str(k),fill='#0f0',stroke_width=2,stroke_fill='#000',font_size=26)
            ims.append(t)
    W=5;o=Image.new('RGB',(W*700,((len(ims)+W-1)//W)*700))
    for i,t in enumerate(ims):o.paste(t,(i%W*700,i//W*700))
    o.resize((o.width//2,o.height//2)).save('isl.png')
