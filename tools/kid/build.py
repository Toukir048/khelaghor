# Builds the six people of SquadPlay (drawn by Toukir) as 3D shapes: every piece is a distance field, turned into a mesh, given its colour
# row, its shade and its bones. Run: python3 tools/kid/build.py [names] -> /tmp/kid/<name>.npz ; pack.py writes models/kid.
import numpy as np, sys, os, math
from numba import njit, prange
from skimage.measure import marching_cubes
import fast_simplification as fs
A48=math.radians(48);DX,DY=math.cos(A48),-math.sin(A48)
BONES=['hips','spine','chest','neck','head','uarmL','farmL','handL','uarmR','farmR','handR','thighL','shinL','footL','thighR','shinR','footR','hair1','hair2','tailL','tailR','skirt']
UP=[-1,0,1,2,3,2,5,6,2,8,9,0,11,12,0,14,15,4,17,4,4,0]
SH=(.112,.892,-.005);U=.158;F=.158
def arm(t,s=1):return (s*(SH[0]+DX*t),SH[1]+DY*t,SH[2])
J=[(0,.545,0),(0,.655,0),(0,.79,0),(0,.93,-.005),(0,.985,-.005)]
for s in(1,-1):J+=[arm(0,s),arm(U,s),arm(U+F,s)]
for s in(1,-1):J+=[(s*.076,.50,0),(s*.082,.295,.004),(s*.086,.092,-.012)]
J=J[:5]+J[5:8]+J[8:11]+J[11:14]+J[14:17]+[(0,1.10,-.16),(0,.86,-.20),(.245,1.33,-.05),(-.245,1.33,-.05),(0,.54,0)]
J=np.array(J,float)

class Fld:
    def __init__(s,lo,hi,h):
        s.lo=np.array(lo,float);s.h=h;s.n=np.ceil((np.array(hi)-s.lo)/h).astype(int)+1;s.d=np.full(s.n,9.,np.float32)
        s.ax=[s.lo[i]+np.arange(s.n[i])*h for i in range(3)];s.X,s.Y,s.Z=np.meshgrid(*s.ax,indexing='ij',sparse=True)
    def add(s,d,k=.0):s.d=np.minimum(s.d,d).astype(np.float32) if k<=0 else smin(s.d,d,k)
    def cut(s,d,k=.004):s.d=-smin(-s.d,d,k)
    def keep(s,d,k=.0):s.d=np.maximum(s.d,d).astype(np.float32) if k<=0 else -smin(-s.d,-d,k)
def smin(a,b,k):
    h=np.maximum(k-np.abs(a-b),0)/k;return (np.minimum(a,b)-h*h*k*.25).astype(np.float32)
def rot(X,Y,Z,rx=0,ry=0,rz=0):
    c,s=math.cos(-rz),math.sin(-rz);X,Y=c*X-s*Y,s*X+c*Y
    c,s=math.cos(-rx),math.sin(-rx);Y,Z=c*Y-s*Z,s*Y+c*Z
    c,s=math.cos(-ry),math.sin(-ry);X,Z=c*X+s*Z,-s*X+c*Z
    return X,Y,Z
def ell(f,c,r,**k):
    X,Y,Z=rot(f.X-c[0],f.Y-c[1],f.Z-c[2],**k);a=np.sqrt((X/r[0])**2+(Y/r[1])**2+(Z/r[2])**2);b=np.sqrt((X/r[0]**2)**2+(Y/r[1]**2)**2+(Z/r[2]**2)**2);return a*(a-1)/np.maximum(b,1e-6)
def box(f,c,r,e=.01,**k):
    X,Y,Z=rot(f.X-c[0],f.Y-c[1],f.Z-c[2],**k);q=[np.abs(v)-(w-e) for v,w in zip((X,Y,Z),r)];return np.sqrt(sum(np.maximum(v,0)**2 for v in q))+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-e
def cap(f,a,b,ra,rb,flat=None,n=None):
    a,b=np.array(a,float),np.array(b,float);u=b-a;L=u@u;px,py,pz=f.X-a[0],f.Y-a[1],f.Z-a[2];t=np.clip((px*u[0]+py*u[1]+pz*u[2])/L,0,1);dx,dy,dz=px-t*u[0],py-t*u[1],pz-t*u[2];r=ra+(rb-ra)*t
    if flat is None:return np.sqrt(dx*dx+dy*dy+dz*dz)-r
    m=dx*n[0]+dy*n[1]+dz*n[2];q=np.maximum(dx*dx+dy*dy+dz*dz-m*m,0);return (np.sqrt(q+(m/flat)**2)-r)*min(1,flat*1.25)
def torus(f,c,R,r,**k):
    X,Y,Z=rot(f.X-c[0],f.Y-c[1],f.Z-c[2],**k);return np.sqrt((np.sqrt((X/R[0])**2+(Z/R[1])**2)-1)**2*(R[0]*R[1])+Y*Y)-r
@njit(parallel=True,fastmath=True,cache=True)
def locks(d,lx,ly,lz,h,S,k):
    n0,n1,n2=d.shape
    for i in prange(n0):
        x=lx+i*h
        for s in range(S.shape[0]):
            ax,ay,az,bx,by,bz,ra,rb,nx,ny,nz,fl=S[s];R=max(ra,rb)+.03
            if x<min(ax,bx)-R or x>max(ax,bx)+R:continue
            j0=max(0,int((min(ay,by)-R-ly)/h));j1=min(n1,int((max(ay,by)+R-ly)/h)+2);q0=max(0,int((min(az,bz)-R-lz)/h));q1=min(n2,int((max(az,bz)+R-lz)/h)+2)
            ux,uy,uz=bx-ax,by-ay,bz-az;L=ux*ux+uy*uy+uz*uz+1e-12
            for j in range(j0,j1):
                y=ly+j*h
                for q in range(q0,q1):
                    z=lz+q*h;px,py,pz=x-ax,y-ay,z-az;t=(px*ux+py*uy+pz*uz)/L;t=0. if t<0 else 1. if t>1 else t
                    dx,dy,dz=px-t*ux,py-t*uy,pz-t*uz;r=ra+(rb-ra)*t;m=dx*nx+dy*ny+dz*nz;w=dx*dx+dy*dy+dz*dz-m*m
                    if w<0:w=0.
                    v=(math.sqrt(w+(m/fl)**2)-r)*min(1.,fl*1.3);a=d[i,j,q];e=k-abs(a-v);d[i,j,q]=(a if a<v else v)-(e*e/k*.25 if e>0 else 0.)
HC=np.array([0,1.215,-.012]);HR=np.array([.236,.246,.236])
def scalp(th,ph,lift=0.):
    v=np.array([math.sin(ph)*math.sin(th),math.cos(ph),math.sin(ph)*math.cos(th)]);return HC+HR*v*(1+lift),v/np.linalg.norm(v)
def strand(pts,rad,fl=.55,cen=HC):
    out=[]
    for i in range(len(pts)-1):
        a,b=pts[i],pts[i+1];m=(a+b)/2;n=m-np.array([cen[0],max(cen[1],m[1]) if m[1]<cen[1] else cen[1],cen[2]]);t=(b-a)/(np.linalg.norm(b-a)+1e-9);n=n-t*(n@t);n/=np.linalg.norm(n)+1e-9;out.append([*a,*b,rad[i],rad[i+1],*n,fl])
    return out
def lock(th,end,w=.05,start=6,twist=0,lift=.0,kick=.10,n=9,fl=.5,tip=.004,crown=None):
    # from the crown over the head; angles in degrees, th 0 is the front
    P=[];R=[]
    for i in range(n):
        t=i/(n-1);p,_=scalp(math.radians(th+twist*t*t),math.radians(start+(end-start)*t),lift+kick*max(0,t-.62)**2*6);P.append(p);R.append(w*min(1,.45+t*1.8)*(1-max(0,(t-.45)/.55)**1.7)+tip)
    return strand(P,R,fl)
def fall(th,to,w=.05,wave=0,flare=.02,phase=0,n=16,fl=.6,start=8,tip=.006,curl=0,side=0):
    P=[];R=[];a=math.radians(th);pe=math.radians(88);e,_=scalp(a,pe)
    for i in range(6):P.append(scalp(a,math.radians(start)+(pe-math.radians(start))*i/6)[0])
    for i in range(n-5):
        t=i/(n-6);y=e[1]+(to-e[1])*t;o=flare*t+wave*math.sin(t*9+phase)*min(1,t*2);d=np.array([math.sin(a),0,math.cos(a)]);p=np.array([e[0],y,e[2]])+d*o;p[0]+=side*t*t;P.append(p+d*curl*max(0,t-.8)*5*.2)
    m=len(P)
    for i in range(m):t=i/(m-1);R.append(w*min(1,.4+t*2)*(1-max(0,(t-.80)/.20)**2.4*.80)+tip)
    return strand(P,R,fl)

class Kid:
    def __init__(s,name):s.name=name;s.parts=[]
    def mesh(s,f,color,skin,tris,shade=None,k=0):
        v,t,_,_=marching_cubes(f.d,0,spacing=(f.h,)*3);v=v+f.lo;t=t[:,::-1].astype(np.int64)
        if len(t)>tris:v,t=fs.simplify(v.astype(np.float32),t.astype(np.int32),target_reduction=1-tris/len(t),agg=4)
        v=np.asarray(v,float);t=np.asarray(t)
        # normals from the field: smooth however few triangles there are
        g=np.gradient(f.d,f.h);from scipy.ndimage import map_coordinates as mc
        q=((v-f.lo)/f.h).T;n=np.stack([mc(c,q,order=1,mode='nearest') for c in g],1);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
        a,b,c=v[t[:,0]],v[t[:,1]],v[t[:,2]];fn=np.cross(b-a,c-a)
        if (fn*n[t[:,0]]).sum()<0:t=t[:,::-1]
        s.parts.append(dict(v=v,n=n,t=t,c=color,skin=skin,shade=shade,f=f))

# ---------------------------------------------------------------- bones for each kind of piece
sm=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def W(v,kind):
    n=len(v);w=np.zeros((n,len(BONES)));x,y,z=v.T;I=BONES.index
    if kind in BONES:w[:,I(kind)]=1;return w
    if kind=='torso':
        a=sm(y,.57,.66);b=sm(y,.70,.80);w[:,0]=1-a;w[:,1]=a*(1-b);w[:,2]=a*b;return w
    if kind=='top':                                       # sleeves and body in one piece
        w=W(v,'torso')
        for s,o in((1,5),(-1,8)):
            al=(x*s-SH[0])*DX+(y-SH[1])*DY;pr=np.abs((x*s-SH[0])*DY-(y-SH[1])*DX);k=sm(al,-.012,.05)*sm(x*s,.105,.15)*(1-sm(pr,.078,.112));e=sm(al,U-.035,U+.035);w*=(1-k)[:,None];w[:,o]+=k*(1-e);w[:,o+1]+=k*e
        return w
    if kind=='leg':
        side=sm(x,-.012,.012);h=sm(y,.455,.545);e=1-sm(y,.262,.33)
        for k,o in((side,11),(1-side,14)):w[:,o]+=k*(1-h)*(1-e);w[:,o+1]+=k*(1-h)*e
        w[:,0]+=h;return w
    if kind=='skirt':
        side=sm(x,-.05,.05);d=1-sm(y,.44,.55);w[:,0]=1-d*.62;w[:,11]=d*.62*side;w[:,14]=d*.62*(1-side);return w
    if kind=='long':
        a=1-sm(y,.98,1.16);b=1-sm(y,.72,.92);w[:,4]=1-a;w[:,17]=a*(1-b);w[:,18]=a*b;return w
    raise KeyError(kind)

R=.0048
def rbox(f,c,r,e,t,ry):
    X,Y,Z=rot(f.X-c[0],f.Y-c[1],f.Z-c[2],ry=ry);q=np.sqrt(np.maximum(np.abs(X)-(r[0]-e),0)**2+np.maximum(np.abs(Y)-(r[1]-e),0)**2)+np.minimum(np.maximum(np.abs(X)-(r[0]-e),np.abs(Y)-(r[1]-e)),0)-e;return np.maximum(q,np.abs(Z)-t)
def head(K,girl):
    f=Fld((-.27,.90,-.22),(.27,1.45,.25),R)
    f.add(ell(f,(0,1.20,-.012),(.192,.205,.187)));f.add(ell(f,(0,1.088,.022),(.168 if not girl else .165,.104,.150)),.10);f.add(ell(f,(0,1.025,.062),(.075,.045,.070)),.07)
    f.add(ell(f,(0,1.083,.176),(.011,.012,.012)),.022)
    for s in(1,-1):f.add(ell(f,(s*.196,1.098,-.012),(.030,.050,.026),rz=-s*.22,ry=s*.35),.016);f.cut(ell(f,(s*.214,1.100,.006),(.016,.031,.016),rz=-s*.22),.012)
    f.add(cap(f,(0,.90,-.012),(0,1.03,-.012),.052,.055),.03);K.mesh(f,'face','head',2600)
def hand(K):
    for s,b in((1,'handL'),(-1,'handR')):
        c=np.array(arm(U+F+.040,s));u=np.array([s*DX,DY,0]);n=np.array([s*DY,-DX,0]);f=Fld(c-.085,c+.085,.0030)   # n: towards the palm
        f.add(cap(f,c-u*.055,c-u*.008,.024,.028));f.add(ell(f,c+u*.006,(.034,.034,.034)),.018)
        for i in range(4):
            z=.0235-.0155*i;k=c+u*(.030-.003*abs(i-1.2))+np.array([0,0,z-.002]);r=.0125-.0008*abs(i-1)
            f.add(cap(f,k-u*.012-n*.008,k+n*.004,r,r),.005);f.add(cap(f,k+n*.004,k+n*.024-u*.012,r,r*.95),.004);f.add(cap(f,k+n*.024-u*.012,k+n*.020-u*.030,r*.95,r*.9),.005)
        f.add(cap(f,c+u*(-.022)+np.array([0,0,.026]),c+u*.012+n*.020+np.array([0,0,.036]),.0125,.0115),.010);f.add(cap(f,c+u*.012+n*.020+np.array([0,0,.036]),c+u*.020+n*.031+np.array([0,0,.020]),.0115,.010),.006)
        K.mesh(f,'skin',b,700)
def folds(f,amp,*waves):
    d=0
    for (kx,ky,kz,p) in waves:d=d+np.sin(f.X*kx+f.Y*ky+f.Z*kz+p)
    return d*amp
def top(K,c,cuff,style='hoodie',crop=0,open_=False,string=None,pocket=True):
    g=lambda:Fld((-.40,.46,-.26),(.40,1.03,.22),R);f=g();hem=.535+crop
    body=ell(f,(0,.70,0),(.150,.245,.112));f.add(body);f.add(ell(f,(0,.60,.004),(.163,.105,.122)),.06);f.add(cap(f,(-.075,.885,-.008),(.075,.885,-.008),.056,.056),.05)
    for s in(1,-1):
        f.add(cap(f,arm(.0,s),arm(U*.85,s),.062,.068),.035);f.add(cap(f,arm(U*.8,s),arm(U+F-.045,s),.068,.071),.03);f.add(ell(f,arm(U+F-.062,s),(.066,.052,.066),rz=s*(math.pi/2-A48)),.02)
    f.d=f.d+folds(f,.0011,(18,60,24,0),(-34,46,-30,2),(52,30,10,4)).astype(np.float32)
    inner=f.d.copy();f.keep(hem-f.Y,.012)
    for s in(1,-1):f.cut((lambda al:-(al-(U+F-.026)))( (f.X*s-SH[0])*DX+(f.Y-SH[1])*DY)*1.,.008) if False else None
    al=lambda s:(f.X*s-SH[0])*DX+(f.Y-SH[1])*DY
    for s in(1,-1):f.keep(np.where(f.X*s>.13,al(s)-(U+F-.018),-1),.010)
    f.cut(cap(f,(0,.90,.0),(0,1.06,.012),.060,.085),.012)
    if open_:                                              # a jacket: open in front
        f.cut(np.maximum(np.abs(f.X)-(.030+.05*np.clip(f.Y-.62,0,.4)),-(f.Z-.02)),.012)
    if style!='plain' and pocket and not open_:
        p=np.maximum(np.maximum(inner-.007,np.abs(f.X)-(.098-.32*np.clip(f.Y-.60,0,1))),np.maximum(f.Y-.672,-(f.Y-.572)));f.add(np.maximum(p,-f.Z),.004)
    if style=='hoodie':
        f.add(torus(f,(0,.922,-.012),(.088,.080),.026,rx=.30),.012);f.add(ell(f,(0,.890,-.112),(.128,.105,.044),rx=.30),.045);f.add(torus(f,(0,.945,-.060),(.105,.082),.022,rx=.62),.02);f.cut(ell(f,(0,.985,-.045),(.088,.055,.070),rx=.5),.015)
        f.add(cap(f,(.052,.905,.075),(.012,.868,.103),.021,.012),.016);f.add(cap(f,(-.052,.905,.075),(-.012,.868,.103),.021,.012),.016);f.cut(cap(f,(0,.90,.005),(0,1.08,.03),.056,.10),.010)
    else:f.add(torus(f,(0,.915,-.006),(.074,.066),.011,rx=.2),.008)
    K.mesh(f,c,'top',5200)
    # ribbed hem and cuffs
    f=g();q=np.sqrt((f.X/ .152)**2+((f.Z-.004)/.113)**2);a=np.arctan2(f.Z,f.X);r=(q-1)*.125-.002+np.cos(a*56)*.0011
    if style!='jacket' or 1:
        b=np.maximum(r,np.abs(f.Y-(hem+.004))-.021);f.add(b)
        if open_:f.cut(np.maximum(np.abs(f.X)-.031,-(f.Z-.02)),.006)
        f.cut(np.maximum(r+.03,np.abs(f.Y-hem)-.05),.004);K.mesh(f,cuff,'torso',1000)
    for s,o in((1,'farmL'),(-1,'farmR')):
        m=np.array(arm(U+F-.016,s));f=Fld(m-.075,m+.075,.0032);X,Y,Z=f.X-m[0],f.Y-m[1],f.Z-m[2];l=X*s*DX+Y*DY;n=X*s*DY-Y*DX;q=np.sqrt(n*n+Z*Z);a=np.arctan2(Z,n);f.add(np.maximum(q-.043-np.cos(a*22)*.0011,np.abs(l)-.019)-.003);K.mesh(f,cuff,o,420)
    if string:
        f=Fld((-.06,.70,.05),(.06,.90,.16),.0024)
        for s in(1,-1):f.add(cap(f,(s*.026,.872,.106),(s*.029,.80,.1235),.0056,.0056));f.add(cap(f,(s*.029,.80,.1235),(s*.029,.755,.1265),.0056,.0052),.003);f.add(cap(f,(s*.029,.757,.1265),(s*.029,.742,.1265),.0075,.0075),.002)
        K.mesh(f,string,'chest',700)
    return inner
def surf(z0,x,y,rx=.150,ry=.245,rz=.112,cy=.70):return rz*math.sqrt(max(0,1-(x/rx)**2-((y-cy)/ry)**2))
def logo(K,c,strokes,at,k=1.,r=.0042):
    f=Fld((at[0]-.09,at[1]-.09,.03),(at[0]+.09,at[1]+.09,.17),.0021)
    zz=lambda x,y:max(surf(0,x,y),.122*math.sqrt(max(0,1-(x/.163)**2-((y-.60)/.105)**2)) if abs(y-.6)<.1 else 0)+.0055
    for (x0,y0,x1,y1) in strokes:
        n=4
        for i in range(n):
            p=[(at[0]+k*(x0+(x1-x0)*t),at[1]+k*(y0+(y1-y0)*t)) for t in(i/n,(i+1)/n)];f.add(cap(f,(*p[0],zz(*p[0])),(*p[1],zz(*p[1])),r,r))
    K.mesh(f,c,'chest' if at[1]>.72 else 'torso',700)
def pants(K,c,wide=0,pockets=True,p2=None):
    g=lambda:Fld((-.24,.03,-.18),(.24,.60,.18),R);f=g();f.add(ell(f,(0,.525,0),(.136,.075,.098)))
    for s in(1,-1):
        f.add(cap(f,(s*.072,.49,0),(s*.084,.30,.003),.069,.066+wide),.03);f.add(cap(f,(s*.084,.30,.003),(s*.088,.125,-.004),.066+wide,.068+wide*1.3),.03);f.add(torus(f,(s*.088,.105,-.004),(.047+wide,.047+wide),.021),.018)
        for y,r in((.165,.0035),(.21,.0025)):f.d=f.d-(np.exp(-((f.Y-y-.02*np.sin(f.X*40+f.Z*30))/.010)**2)*r*(f.X*s>0)).astype(np.float32)
    f.d=f.d+folds(f,.0012,(30,70,26,1),(-44,58,20,3)).astype(np.float32);f.keep(np.maximum(.078-f.Y,f.Y-.565),.012);K.mesh(f,c,'leg',3400)
    if pockets:
        f=g()
        for s in(1,-1):f.add(box(f,(s*(.140+wide),.335,-.002),(.019,.047,.044),.010,rz=-s*.05));f.add(box(f,(s*(.146+wide),.376,-.002),(.019,.016,.048),.007,rz=-s*.05),.002)
        K.mesh(f,p2 or c,'leg',900)
        f=g()
        for s in(1,-1):f.add(ell(f,(s*(.166+wide),.372,-.002),(.004,.006,.006)))
        K.mesh(f,'metal','leg',160)
def shoes(K,up,sole,toe,lace,boot=None,tongue=None):
    for s,b in((1,'footL'),(-1,'footR')):
        x=s*.090;g=lambda:Fld((x-.085,-.01,-.11),(x+.085,.26 if boot else .16,.16),.0036);f=g()
        base=lambda f,e=0:smin(ell(f,(x+s*.004,.045,.062),(.054+e,.052,.062+e)),ell(f,(x,.052,-.030),(.046+e,.058,.052+e)),.05)
        f.add(base(f));f.add(cap(f,(x,.05,-.022),(x,.098 if not boot else .185,-.024),.045,.042 if not boot else .052),.03);f.keep(.022-f.Y,.006);f.cut(cap(f,(x,.105 if not boot else .20,-.024),(x,.2 if not boot else .27,-.024),.034 if not boot else .043,.04 if not boot else .045),.006);K.mesh(f,up,b,1300)
        f=g();f.add(base(f,.007));f.keep(np.maximum(f.Y-.031,-(f.Y-.002)),.007);K.mesh(f,sole,b,700)
        f=g();f.add(base(f,.0035));f.keep(np.maximum(.064-f.Z+ (f.Y-.03)*.5,.028-f.Y),.005);f.keep(f.Y-.072,.004);K.mesh(f,toe,b,420)
        f=g()
        for i in range(3 if not boot else 5):
            t=i/2;p=(x,.080+t*.016,.052-t*.021) if not boot else (x,.088+i*.026,.050-min(i,2)*.012);w=.024
            f.add(cap(f,(p[0]-w,p[1]-.006,p[2]-.002),(p[0],p[1]+.006,p[2]+.004),.0055,.0055));f.add(cap(f,(p[0]+w,p[1]-.006,p[2]-.002),(p[0],p[1]+.006,p[2]+.004),.0055,.0055))
        K.mesh(f,lace,b,420)
        if boot:
            f=g()
            for y in(.115,.172):q=np.sqrt((f.X-x)**2+(f.Z+.024)**2);f.add(np.maximum(np.abs(q-.053)-.005,np.abs(f.Y-y)-.009)-.002);f.add(box(f,(x+s*.054,y,-.018),(.006,.013,.013),.003))
            K.mesh(f,boot,b,700)
def legs(K,sock,to,band=None):
    f=Fld((-.16,.04,-.08),(.16,.53,.08),.0042)
    for s in(1,-1):f.add(cap(f,(s*.066,.50,0),(s*.080,.30,.004),.053,.042));f.add(cap(f,(s*.080,.30,.004),(s*.088,.10,-.014),.042,.035),.02);f.add(ell(f,(s*.083,.225,-.014),(.040,.07,.040)),.02)
    d=f.d.copy();f.keep(.05-f.Y);K.mesh(f,'skin','leg',1500);f=Fld((-.16,.04,-.08),(.16,.53,.08),.0042);f.d=d-.0045;f.keep(np.maximum(f.Y-to,.07-f.Y),.004);f.add(np.maximum(np.maximum(d-.0085,np.abs(f.Y-to+.008)-.008),-9),.003);K.mesh(f,sock,'leg',900)
    if band:f=Fld((-.16,.04,-.08),(.16,.53,.08),.0042);f.d=np.maximum(d-.006,np.abs(f.Y-band[1])-band[2]).astype(np.float32);f.keep(-f.X*band[3] if band[3] else f.X*0-1);K.mesh(f,band[0],'leg',500)
def skirt(K,c,trim=None,n=17,hem=.405,waist=None):
    f=Fld((-.25,.38,-.23),(.25,.60,.23),.0042);a=np.arctan2(f.X,f.Z+.0);t=np.clip((.565-f.Y)/(.565-hem),0,1);p=np.abs(((a*n/(2*np.pi))%1)*2-1);r=.128+.068*t**.85+(p-.5)*.017*t;q=np.sqrt(f.X**2+(f.Z*1.16)**2);f.add((q-r)*.8);f.keep(np.maximum(hem-f.Y+(p-.5)*.004,f.Y-.572),.004);f.cut(np.maximum((q-r+.012),f.Y-.47),.006);d=q-r;K.mesh(f,c,'skirt',2600)
    if trim:
        for (y,h) in trim[1]:
            f=Fld((-.25,.38,-.23),(.25,.60,.23),.0036);a=np.arctan2(f.X,f.Z);t=np.clip((.565-f.Y)/(.565-hem),0,1);p=np.abs(((a*n/(2*np.pi))%1)*2-1);r=.128+.068*t**.85+(p-.5)*.017*t;q=np.sqrt(f.X**2+(f.Z*1.16)**2);f.d=np.maximum((np.abs(q-r-.001)-.0035)*.8,np.abs(f.Y-hem-y)-h).astype(np.float32);K.mesh(f,trim[0],'skirt',1300)
    if waist:f=Fld((-.25,.5,-.23),(.25,.62,.23),.0036);f.d=np.maximum(np.abs(np.sqrt(f.X**2+(f.Z*1.16)**2)-.131)-.005,np.abs(f.Y-.560)-.011).astype(np.float32)-.001;K.mesh(f,waist,'hips',600);f=Fld((-.04,.53,.08),(.04,.59,.15),.0026);f.add(box(f,(0,.56,.119),(.018,.013,.005),.003));f.cut(box(f,(0,.56,.119),(.010,.006,.02),.002),.001);K.mesh(f,'metal','hips',200)
def hair(K,c,S,k=.010,base=None,tris=5200,kind='head',lo=(-.34,.95,-.34),hi=(.34,1.55,.32),h=.0046,opening=True):
    f=Fld(lo,hi,h)
    if base:f.add(ell(f,HC,HR*base));f.cut(np.maximum(ell(f,(0,1.075,.16),(.215,.185,.21)),-(f.Z+.005)),.02);f.cut(f.Y-1.165-np.clip(f.Z,-1,.0)*.50,.02)
    locks(f.d,*f.lo,h,np.array(S,np.float64),k);f.cut(ell(f,(0,1.19,-.012),(.180,.190,.172)),.004);K.mesh(f,c,kind,tris)
rnd=np.random.RandomState
def short(seed,part=12,messy=1.):
    # three layers: low at the back, a full one round the middle, loose tufts on top; tips turn out
    r=rnd(seed);S=[]
    for i in range(11):th=100+i*160/10+r.uniform(-4,4);S+=lock(th,r.uniform(126,136),.054,kick=.06*messy,twist=r.uniform(-14,14),lift=-.05,fl=.6)
    for i in range(12):th=82+i*196/11+r.uniform(-6,6);S+=lock(th,r.uniform(104,117),.060,kick=.24*messy,twist=r.uniform(-22,22),lift=.03,fl=.62)
    for i in range(10):th=78+i*204/9+r.uniform(-8,8);S+=lock(th,r.uniform(80,94),.062,kick=.30*messy,twist=r.uniform(-26,26),lift=.075,fl=.62)
    for s in(1,-1):S+=lock(s*84,113,.034,kick=.05,twist=-s*8,lift=.0,fl=.5);S+=lock(s*66,108,.040,kick=.14*messy,twist=s*16,lift=.035,fl=.55);S+=lock(s*78,99,.052,kick=.34*messy,twist=s*18,lift=.055,fl=.6);S+=lock(s*70,84,.056,kick=.34*messy,twist=s*22,lift=.09,fl=.6)
    for a,e,t,w in((-54,100,-8,.046),(-37,103,-12,.048),(-18,100,-14,.048),(part-13,99,-8,.044),(part-3,93,-6,.036),(part+8,92,12,.038),(part+22,101,12,.048),(part+38,101,10,.047)):S+=lock(a,e,w,kick=.07,twist=t,lift=.06,fl=.55)
    for i in range(9):S+=lock(i*40+r.uniform(-9,9),r.uniform(50,68),.054,kick=.26*messy,twist=r.uniform(-34,34),lift=.095,start=2,fl=.6)
    c,_=scalp(0,0,.125);S+=strand([c+np.array(q) for q in((-.05,-.03,-.03),(-.030,.012,-.01),(.0,.034,.004),(.034,.030,.014),(.058,.008,.022))],[.016,.017,.015,.011,.004],.8);return S
def bangs(part=10,low=0):
    S=[]
    for a,e,t,w in((-60,112,-4,.042),(-46,104,-12,.045),(-30,102,-10,.049),(-13,101,-10,.048),(part-7,99,-12,.044),(part+4,92,2,.034),(part+11,93,18,.040),(part+23,99,18,.047),(part+37,103,12,.045),(part+48,111,6,.040)):S+=lock(a,e+low,w,kick=.03,twist=t,lift=.05,fl=.5)
    for i in range(12):S+=lock(68+i*224/11,100,.060,kick=0,lift=.03,fl=.5)
    return S
def sidelock(K):return sum([strand([scalp(math.radians(s*66),math.radians(70),.06)[0],scalp(math.radians(s*67),math.radians(95),.06)[0],np.array([s*.205,1.09,.075]),np.array([s*.192,1.0,.095]),np.array([s*.172,.93,.105])],[.030,.034,.029,.021,.004],.55) for s in(1,-1)],[])
def long_(seed,to=.66,wave=.0,flare=.045):
    r=rnd(seed);S=[]
    for i in range(17):th=78+i*204/16;S+=fall(th+r.uniform(-3,3),to+r.uniform(-.02,.015)+.035*abs(math.cos(math.radians(th))) ,.062,wave,flare+r.uniform(-.01,.015),r.uniform(0,2) if wave else 0,side=math.sin(math.radians(th))*.055,curl=-.25)
    for i in range(12):th=88+i*184/11;S+=fall(th+r.uniform(-4,4),to+.05+r.uniform(-.01,.05),.054,wave*1.2,flare+.036,r.uniform(0,3),side=math.sin(math.radians(th))*.06)
    return S
def longhair(K,c,seed,to,wave,flare=.045):hair(K,c,long_(seed,to,wave,flare),.012,None,5200,'long',(-.56,to-.10,-.50),(.56,1.52,.22),.0060)
def bow(K,c,at,s,k=1.):
    f=Fld(np.array(at)-.075*k,np.array(at)+.075*k,.0028);a=np.array(at)
    for u in(1,-1):f.add(ell(f,a+np.array([0,u*.0,u*.030])*k,(.010*k,.019*k,.024*k),rx=u*.25));f.cut(ell(f,a+np.array([s*.010,0,u*.034])*k,(.006*k,.008*k,.012*k)),.004);f.add(cap(f,a,a+np.array([0,-.036,u*.020])*k,.006*k,.009*k),.004)
    f.add(ell(f,a,(.013*k,.012*k,.012*k)),.003);K.mesh(f,c,'head',500)

def boy(K):
    head(K,0);hand(K);top(K,'top','top2',string='white');logo(K,'white',[(-.018,.012,-.012,-.012),(-.012,-.012,0,.004),(0,.004,.012,-.012),(.012,-.012,.018,.012)],(.066,.80),.9);pants(K,'bottom');shoes(K,'shoes','white','white','shoes');hair(K,'hair',short(3),.0070,.985)
def girl(K):
    head(K,1);hand(K);top(K,'top','top2',string='white');logo(K,'white',[(-.018,.012,-.012,-.012),(-.012,-.012,0,.004),(0,.004,.012,-.012),(.012,-.012,.018,.012)],(.066,.80),.9);legs(K,'white',.155);skirt(K,'bottom');shoes(K,'shoes','white','white','shoes');hair(K,'hair',bangs(14)+sidelock(K),.0070,.99);longhair(K,'hair',5,.64,.010)
    for s in(1,-1):bow(K,'ribbon',(s*.283,1.262,.045),s,1.15)
def cool(K):
    head(K,0);hand(K);inner=top(K,'top','top2',open_=True)
    f=Fld((-.2,.5,-.16),(.2,.96,.16),R);f.add(ell(f,(0,.70,0),(.122,.24,.100)));f.add(ell(f,(0,.60,.004),(.126,.10,.108)),.06);f.add(cap(f,(0,.86,-.004),(0,.915,-.004),.060,.054),.03);f.keep(np.maximum(.525-f.Y,np.maximum(np.abs(f.X)-.085,-f.Z)),.01);K.mesh(f,'white','torso',1200)
    f=Fld((-.40,.46,-.26),(.40,1.03,.22),R);f.d=inner-.0035                                                # white stripes down the sleeves
    keep=None
    for s in(1,-1):
        al=(f.X*s-SH[0])*DX+(f.Y-SH[1])*DY;n=(f.X*s-SH[0])*DY-(f.Y-SH[1])*DX;q=np.maximum(np.maximum(np.maximum(np.abs(f.Z)-.011,n+.004),np.maximum(-al-.01,al-(U+F-.05))),.118-f.X*s);keep=q if keep is None else np.minimum(keep,q)
    f.keep(keep,.002);K.mesh(f,'white','top',1100)
    f=Fld((-.06,.72,.05),(.06,.86,.15),.0024)
    f.add(cap(f,(0,.835,.0985),(0,.775,.108),.0042,.0042));f.add(cap(f,(0,.775,.108),(0,.755,.1095),.0062,.0062));K.mesh(f,'metal','chest',200)
    pants(K,'bottom');shoes(K,'shoes','white','white','white');hair(K,'hair',short(8,8),.0070,.985)
    f=Fld((-.24,1.06,-.06),(.24,1.2,.24),.0030)
    for s in(1,-1):f.add(rbox(f,(s*.083,1.112,.184),(.069,.054),.028,.0065,s*.36));f.add(cap(f,(s*.146,1.135,.150),(s*.205,1.130,.0),.0065,.006),.004)
    f.add(cap(f,(-.024,1.142,.192),(.024,1.142,.192),.0062,.0062),.006);K.mesh(f,'glass','head',1100)
def cute(K):
    head(K,1);hand(K);top(K,'top','top2','plain',pocket=False);legs(K,'white',.255,('ribbon',.335,.007,0));skirt(K,'bottom');shoes(K,'shoes','white','white','ribbon');hair(K,'hair',bangs(12)+sidelock(K),.0070,.99);longhair(K,'hair',9,.66,.030,.07)
    P=(0,.745);logo(K,'ribbon2',[(-.034,.026,-.022,.040),(-.022,.040,-.010,.028),(.034,.026,.022,.040),(.022,.040,.010,.028),(-.034,.026,-.036,.0),(.034,.026,.036,.0),(-.036,0,-.022,-.020),(.036,0,.022,-.020),(-.022,-.020,.022,-.020)],P,1,.0036);logo(K,'dark',[(-.014,.006,-.014,.004),(.014,.006,.014,.004),(-.005,-.007,0,-.010),(0,-.010,.005,-.007)],P,1,.0044)
    f=Fld((-.37,1.0,-.12),(.37,1.62,.12),.0046);X,Y,Z=f.X,f.Y-1.20,f.Z+.012;q=np.sqrt((X/.288)**2+(Y/.300)**2);f.add(np.maximum(np.sqrt(((q-1)*.275)**2+(Z/1.7)**2)-.0135,-(Y+.03)))
    for s in(1,-1):f.add(ell(f,(s*.292,1.135,.0),(.036,.066,.066)),.012);f.add(ell(f,(s*.310,1.135,.0),(.030,.047,.047)),.006);f.add(cap(f,(s*.150,1.445,-.012),(s*.190,1.555,-.012),.050,.010,.42,(0,0,1)),.012)
    K.mesh(f,'white','head',2200)
    f=Fld((-.37,1.0,-.12),(.37,1.62,.12),.0042)
    for s in(1,-1):f.add(cap(f,(s*.155,1.462,.004),(s*.182,1.530,.0),.028,.006,.45,(0,0,1)));f.add(ell(f,(s*.337,1.135,.0),(.010,.027,.027)))
    K.mesh(f,'ribbon2','head',600)
def grey(K):
    head(K,0);hand(K);top(K,'top','top2',string='dark');pants(K,'bottom',.008,False);shoes(K,'shoes','white','white','white');hair(K,'hair',short(14,16,1.15),.0070,.985)
def goth(K):
    head(K,1);hand(K);f=Fld((-.16,.50,-.12),(.16,.96,.12),.0044);f.add(ell(f,(0,.62,0),(.108,.16,.080)));f.add(ell(f,(0,.55,0),(.126,.06,.092)),.05);f.add(cap(f,(0,.8,0),(0,.93,-.008),.055,.050),.04);K.mesh(f,'skin','torso',800)
    inner=top(K,'top','top2','plain',crop=.115,pocket=False);logo(K,'ribbon',[(-.030,.016,0,0),(-.030,-.012,0,0),(-.030,.016,-.030,-.012),(.030,.016,0,0),(.030,-.012,0,0),(.030,.016,.030,-.012),(0,0,-.016,-.030),(0,0,.016,-.030)],(0,.815),.9,.0042)
    f=Fld((-.40,.46,-.26),(.40,1.03,.22),R);f.d=inner-.003;q=None
    for s in(1,-1):al=(f.X*s-SH[0])*DX+(f.Y-SH[1])*DY;w=np.maximum(np.minimum(np.abs(al-.065),np.abs(al-.105))-.007,.12-f.X*s);q=w if q is None else np.minimum(q,w)
    f.keep(q,.002);K.mesh(f,'ribbon','top',900)
    legs(K,'ribbon',.235,('dark',.355,.008,1));skirt(K,'bottom',('ribbon',[(.022,.006),(.052,.004)]),waist='dark');shoes(K,'shoes','dark','shoes','metal2',boot='strap');hair(K,'hair',bangs(12)+sidelock(K)+sum([lock(92+i*17.6,124,.050,kick=0,lift=.0) for i in range(11)],[]),.0070,1.0)
    for s,b in((1,'tailL'),(-1,'tailR')):
        r=rnd(4);base=np.array([s*.232,1.345,-.05])
        def tail(dx,dz,w,to,ph,c=0):
            P=[base];n=11
            for i in range(1,n):
                t=i/(n-1);P.append(np.array([s*(.232+.115*math.sin(min(1,t*2.2)*1.57)+dx*min(1,t*2)+.022*math.sin(t*5+ph)+max(0,t-.8)*.28),1.345+.055*math.sin(min(1,t*4)*3.14)*(1-t)-(1.345-to)*t**1.15,-.05+dz*min(1,t*2.2)]))
            return strand(P,[(.026+w*min(1,i/3))*(1-max(0,(i/(n-1)-.55)/.45)**1.8*.94) for i in range(n)],.75,np.array([s*.30,1.1,-.05]))
        S=[]
        for dx,dz,w,to,ph in((0,0,.030,.70,0),(.035,.030,.026,.74,1),(.035,-.035,.026,.72,.6),(-.03,.035,.022,.80,1.6),(-.025,-.035,.022,.78,2)):S+=tail(dx,dz,w,to,ph)
        x0,x1=sorted((s*.15,s*.52));hair(K,'hair',S,.010,None,1700,b,(x0,.60,-.20),(x1,1.46,.10),.0052)
        S=[]
        for dx,dz,w,to,ph in((-.055,.012,.017,.76,.4),(-.045,-.012,.017,.73,.8),(-.02,.052,.015,.75,1.3)):S+=tail(dx,dz,w,to,ph)
        hair(K,'ribbon',S,.008,None,900,b,(x0,.60,-.20),(x1,1.46,.10),.0052)
        f=Fld(base-.06,base+.06,.0035);f.add(torus(f,base,(.026,.026),.013,rz=s*.9));K.mesh(f,'ribbon','head',260);bow(K,'ribbon2',(s*.205,1.315,.085),s,.55)
KIDS=dict(boy=boy,girl=girl,cool=cool,cute=cute,grey=grey,goth=goth)
def ao(K):
    # how open each point is, from the whole figure on one coarse grid
    f=Fld((-.56,-.04,-.46),(.56,1.66,.34),.012);from scipy.ndimage import map_coordinates as mc
    for p in K.parts:
        g=p['f'];a=np.maximum(np.floor((g.lo-f.lo)/f.h).astype(int)+1,0);b=np.minimum(np.floor((g.lo+(g.n-1)*g.h-f.lo)/f.h).astype(int),f.n)
        m=np.meshgrid(*[ (f.lo[i]+np.arange(a[i],b[i])*f.h-g.lo[i])/g.h for i in range(3)],indexing='ij');q=mc(g.d,m,order=1);s=f.d[a[0]:b[0],a[1]:b[1],a[2]:b[2]];np.minimum(s,q,out=s)
    for p in K.parts:
        o=0;wt=0
        for d,w in((.014,1),(.028,.9),(.05,.7),(.085,.5)):
            q=p['v']+p['n']*d;s=mc(f.d,((q-f.lo)/f.h).T,order=1,mode='nearest');o+=w*np.clip(s/d,-.2,1);wt+=w
        p['ao']=np.clip(o/wt,0,1)
if __name__=='__main__':
    import time;os.makedirs('/tmp/kid',exist_ok=True)
    for n in(sys.argv[1:] or KIDS):
        t=time.time();K=Kid(n);KIDS[n](K);ao(K);np.savez_compressed(f'/tmp/kid/{n}.npz',J=J,parts=np.array([dict(v=p['v'],n=p['n'],t=p['t'],c=p['c'],ao=p['ao'],w=W(p['v'],p['skin'])) for p in K.parts],dtype=object));print(n,len(K.parts),'parts',sum(len(p['t']) for p in K.parts),'triangles',round(time.time()-t,1),'s',flush=True)
