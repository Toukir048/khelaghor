# Makes the surfaces of the Hide and Seek rooms from numbers: colour (_c) and, in one picture, the way the surface faces (red, green) and
# how rough it is (blue) (_n). Every picture repeats without a seam. python3 surfaces.py <folder> [name ...]
import sys,numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage as nd
from scipy.spatial import cKDTree
OUT=sys.argv[1];ONLY=sys.argv[2:]
def noise(n,beta,seed,ax=1,ay=1,lo=0):
    r=np.random.default_rng(seed);f=np.fft.fft2(r.standard_normal((n,n)));fy=np.fft.fftfreq(n)[:,None]*n*ay;fx=np.fft.fftfreq(n)[None]*n*ax;k=np.hypot(fx,fy);k[0,0]=1;a=k**(-beta);a[k<lo]=0;a[0,0]=0
    v=np.fft.ifft2(f*a).real;lo1,hi=np.percentile(v,[1,99]);return np.clip((v-lo1)/(hi-lo1),0,1)
def warp(v,dx,dy):n=len(v);y,x=np.mgrid[0:n,0:n];return nd.map_coordinates(v,[(y+dy)%n,(x+dx)%n],order=1,mode='wrap')
def smooth(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def save(name,c,h,rough,strength,q=84):
    if c.ndim==2:c=np.repeat(c[...,None],3,2)
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*strength;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*strength;l=np.sqrt(gx*gx+gy*gy+1)
    nn=np.stack([-gx/l*.5+.5,gy/l*.5+.5,np.clip(rough,0,1)],2)
    Image.fromarray((np.clip(c,0,1)*255+.5).astype('u1')).save(f'{OUT}/{name}_c.webp',quality=q,method=6);Image.fromarray((np.clip(nn,0,1)*255+.5).astype('u1')).save(f'{OUT}/{name}_n.webp',quality=q-4,method=6,use_sharp_yuv=True);print(name,c.shape,flush=True)
def bevel(d,w):return smooth(0,w,d)
def plaster():
    n=1024;a=noise(n,1.7,1);b=noise(n,1.1,2);s=noise(n,2.2,3,1,2.4);h=a*.5+b*.22+smooth(.45,.8,s)*.35;c=.90+.06*a-.03*b;tint=np.stack([c+.004,c,c-.012],2);save('plaster',tint,h,.82+.1*b,3.2)
def ceil():
    n=512;y,x=np.mgrid[0:n,0:n];e=np.minimum(np.minimum(x,n-1-x),np.minimum(y,n-1-y)).astype(float);g=np.zeros((n,n));r=np.random.default_rng(5)
    for _ in range(1500):
        X,Y,R=r.integers(0,n),r.integers(0,n),r.uniform(1,2.9);yy,xx=np.ogrid[-4:5,-4:5];m=np.hypot(yy,xx)<R;Y0,X0=np.arange(Y-4,Y+5)%n,np.arange(X-4,X+5)%n;g[np.ix_(Y0,X0)]=np.maximum(g[np.ix_(Y0,X0)],m*r.uniform(.5,1))
    a=noise(n,.9,6);bar=e<9;tile=bevel(e-9,9);c=.88+.05*a-.42*g;c=np.where(bar,.80,c*(.72+.28*tile));h=np.where(bar,1.1,tile*1.0-.5*g+a*.12);save('ceil',c,h,np.where(bar,.4,.95),2.2)
def tile():
    n=1024;R,C=8,4;y,x=np.mgrid[0:n,0:n];th,tw=n//R,n//C;row=y//th;xs=(x+(row%2)*tw//2)%n;col=xs//tw;lx=xs%tw;ly=y%th;e=np.minimum(np.minimum(lx,tw-1-lx),np.minimum(ly,th-1-ly)).astype(float)
    r=np.random.default_rng(7);v=r.uniform(-.045,.045,(R,C))[row,col];tx=r.uniform(-1,1,(R,C))[row,col];ty=r.uniform(-1,1,(R,C))[row,col];g=e<4;wav=noise(n,2.1,8);crk=noise(n,1,9);body=bevel(e-4,13);speck=noise(n,.5,10)
    c=np.where(g,.52+.12*crk,.93+v+.035*(wav-.5)-.03*(1-body));h=np.where(g,0,body*3.2+wav*1.8+(lx/tw*tx+ly/th*ty)*1.1);save('tile',c,h,np.where(g,.92,.10+.06*speck+.12*(1-body)),1.0)
def marble(n,seed,dark):
    a=noise(n,1.9,seed);dx=(noise(n,1.8,seed+1)-.5)*n*.22;dy=(noise(n,1.8,seed+2)-.5)*n*.22;v=warp(noise(n,1.65,seed+3,1,1.8),dx,dy);w=warp(noise(n,1.45,seed+4),dy,dx);ve=1-np.clip(np.abs(v-.5)*17,0,1);ve2=1-np.clip(np.abs(w-.5)*30,0,1);f=noise(n,.7,seed+5)
    if dark:base=np.stack([.17+.09*a,.185+.09*a,.19+.10*a],2);k=(ve**2*.42+ve2**3*.22)*(.35+.65*a);return base+k[...,None]*np.array([.80,.78,.72])+(f[...,None]-.5)*.02
    base=np.stack([.95-.06*a,.945-.06*a,.93-.065*a],2);k=(ve**2*.36+ve2**3*.16)*(.3+.7*a);return base-k[...,None]*np.array([.62,.60,.54])+(f[...,None]-.5)*.015
def checker():
    n=1024;y,x=np.mgrid[0:n,0:n];s=256;i,j=x//s,y//s;W,B=marble(n,20,0),marble(n,30,1);r=np.random.default_rng(11);W2=np.zeros_like(W)
    for a in range(4):
        for b in range(4):
            src=B if (a+b)%2 else W;sx,sy=r.integers(0,n,2);t=np.roll(src,(sy,sx),(0,1))[:s,:s];t=np.rot90(t,r.integers(0,4));W2[b*s:b*s+s,a*s:a*s+s]=t*r.uniform(.95,1.03)
    lx,ly=x%s,y%s;e=np.minimum(np.minimum(lx,s-1-lx),np.minimum(ly,s-1-ly)).astype(float);g=e<2.2;tx=r.uniform(-1,1,(4,4))[j,i];ty=r.uniform(-1,1,(4,4))[j,i];wav=noise(n,2.2,12);c=np.where(g[...,None],.34,W2);h=np.where(g,0,bevel(e-2,6)*1.6+wav*1.2+(lx*tx+ly*ty)/s*.9);save('checker',c,h,np.where(g,.8,.11+.07*noise(n,1.2,13)),1.0)
def terra():
    n=1024;r=np.random.default_rng(14);P=r.uniform(0,n,(2100,2));A=np.concatenate([P+[i*n,j*n] for i in(-1,0,1) for j in(-1,0,1)]);T=cKDTree(A);y,x=np.mgrid[0:n,0:n];wx=(noise(n,1.2,15)-.5)*9;q=np.stack([(x+wx).ravel(),(y+wx.T).ravel()],1);d,k=T.query(q,k=2);edge=((d[:,1]-d[:,0])/2).reshape(n,n);idx=(k[:,0]%2100).reshape(n,n);size=r.uniform(1.5,7,2100);pal=np.array([[.62,.63,.62],[.86,.84,.79],[.72,.62,.50],[.45,.48,.49],[.93,.92,.90],[.60,.47,.40],[.78,.78,.74]]);col=pal[r.integers(0,7,2100)]*r.uniform(.9,1.08,(2100,1))
    f=noise(n,.8,16);chip=smooth(0,1.6,edge-size[idx]);base=np.stack([.83+.05*f,.82+.05*f,.79+.05*f],2);c=base*(1-chip[...,None])+col[idx]*(.95+.08*f[...,None])*chip[...,None];e=np.minimum(np.minimum(x,n-1-x),np.minimum(y,n-1-y));br=e<4;c=np.where(br[...,None],np.array([.72,.60,.36]),c);save('terra',c,noise(n,2.2,17)*1.4+br*.5,np.where(br,.25,.13+.10*f+.05*chip),1.0)
def grain(n,seed,length=9):
    a=noise(n,1.35,seed,1,length);b=noise(n,.55,seed+1,1,length*2.6);ring=noise(n,2.0,seed+2,1,5);fig=np.abs(((ring*9)%1)-.5)*2;pore=smooth(.80,.97,noise(n,.35,seed+3,1,22));return a,b,fig,pore
def woodcol(a,b,fig,pore,tone):v=(.80+.16*a+.05*(b-.5)-.13*fig**2-.20*pore)*tone;return np.stack([v*1.03,v*.985,v*.93],2)
def planks():
    n=1024;C=6;y,x=np.mgrid[0:n,0:n];w=n/C;i=np.minimum((x/w).astype(int),C-1);lx=x-i*w;r=np.random.default_rng(18);A=[grain(n,100+k*10) for k in range(3)];c=np.zeros((n,n,3));h=np.zeros((n,n));ro=np.zeros((n,n))
    for k in range(C):
        cuts=sorted(r.integers(0,n,1).tolist()+[]);a0=cuts[0];a1=(a0+int(n*r.uniform(.42,.58)))%n
        for s,(p,q) in enumerate([(a0,a1),(a1,a0)]):
            ln=(q-p)%n;ys=(y[:,0]-p)%n;m=(ys<ln)[:,None]&(i==k);g=[np.roll(v,(int(r.integers(n)),int(r.integers(n))),(0,1)) for v in A[(k+s)%3]];t=r.uniform(.82,1.10);cc=woodcol(*g,t);e=np.minimum(np.minimum(lx,w-1-lx),np.minimum(ys,ln-1-ys)[:,None]*1.0);bv=bevel(e,5);hh=bv*2.2+g[0]*.45-g[3]*.5+lx/w*r.uniform(-.6,.6);c[m]=(cc*(.45+.55*bv[...,None]))[m];h[m]=hh[m];ro[m]=(.30+.16*g[0]+.25*g[3]+.3*(1-bv))[m]
    save('planks',c,h,ro,1.2)
def herring():
    n=1024;w=64;r=np.random.default_rng(19);A=[grain(n,200+k*10) for k in range(3)];c=np.zeros((n,n,3));h=np.zeros((n,n));ro=np.ones((n,n))*.4;L=w*4
    ly,lx=np.mgrid[0:L,0:w];e=np.minimum(np.minimum(lx,w-1-lx),np.minimum(ly,L-1-ly)).astype(float);bv=bevel(e,4.5)
    for i in range(16):
        for j in range(16):
            k=(i-j)%8
            if k not in(0,7):continue
            g0=A[r.integers(3)];oy,ox=r.integers(0,n-L),r.integers(0,n-w);g=[v[oy:oy+L,ox:ox+w] for v in g0];cc=woodcol(*g,r.uniform(.82,1.10))*np.array([1,1,r.uniform(.95,1.0)]);cc=cc*(.42+.58*bv[...,None]);hh=bv*2.2+g[0]*.4-g[3]*.5+lx/w*r.uniform(-.7,.7)+ly/L*r.uniform(-.7,.7);rr=.26+.14*g[0]+.25*g[3]+.3*(1-bv)
            if k==0:cc,hh,rr=cc.transpose(1,0,2),hh.T,rr.T
            Y=(np.arange(hh.shape[0])+j*w)%n;X=(np.arange(hh.shape[1])+i*w)%n;I=np.ix_(Y,X);c[I]=cc;h[I]=hh;ro[I]=rr
    save('herring',c,h,ro,1.2)
def wood():
    n=1024;g=grain(n,300,11);save('wood',woodcol(*g,1.06),g[0]*.6-g[3]*.7,.34+.14*g[0]+.25*g[3],1.1)
def carpet():
    n=1024;m=n*2;im=Image.new('L',(m,m),118);d=ImageDraw.Draw(im);s=m//4
    def dia(X,Y,R,v):
        for ox in(-m,0,m):
            for oy in(-m,0,m):d.polygon([(X+ox,Y+oy-R),(X+ox+R,Y+oy),(X+ox,Y+oy+R),(X+ox-R,Y+oy)],fill=v)
    def ros(X,Y,R,v,k=8):
        for ox in(-m,0,m):
            for oy in(-m,0,m):
                p=[(X+ox+np.cos(t)*R*(.62+.38*abs(np.cos(t*k/2))),Y+oy+np.sin(t)*R*(.62+.38*abs(np.cos(t*k/2)))) for t in np.linspace(0,2*np.pi,96)];d.polygon(p,fill=v)
    for i in range(4):
        for j in range(4):
            X,Y=i*s,j*s;dia(X,Y,s*.47,196);dia(X,Y,s*.40,132);ros(X,Y,s*.27,222);ros(X,Y,s*.17,96);ros(X,Y,s*.09,240,6);X+=s//2;Y+=s//2;dia(X,Y,s*.47,100);dia(X,Y,s*.40,164);ros(X,Y,s*.25,84);ros(X,Y,s*.15,214);ros(X,Y,s*.07,110,6)
    p=np.asarray(im.resize((n,n),Image.LANCZOS)).astype(float)/255;y,x=np.mgrid[0:n,0:n];T=n/128;tuft=np.abs(np.sin(x/n*np.pi*170))*np.abs(np.sin(y/n*np.pi*170+np.pi/2*((x/n*170).astype(int)%2)));f=noise(n,.5,40);a=noise(n,1.6,41);c=(.42+.60*p)*(.78+.22*tuft)*(.93+.12*f)*(.94+.1*a);save('carpet',c,tuft*.9+f*.9+p*1.2,np.full((n,n),.97),1.1,80)
def paper():
    n=1024;m=2048;im=Image.new('L',(m,m),0);d=ImageDraw.Draw(im)
    def bez(P,k=26):
        t=np.linspace(0,1,k)[:,None];P=[np.array(p,float) for p in P];return ((1-t)**3*P[0]+3*(1-t)**2*t*P[1]+3*(1-t)*t*t*P[2]+t**3*P[3]).tolist()
    def shape(pts,X,Y,S,v=255):
        for sx in(-1,1):
            for ox in(-m,0,m):
                for oy in(-m,0,m):d.polygon([(X+ox+sx*a*S,Y+oy+b*S) for a,b in pts],fill=v)
    def leaf(a,b,w):
        a,b=np.array(a,float),np.array(b,float);u=b-a;q=np.array([-u[1],u[0]])*w;return bez([a,a+u*.25+q,a+u*.7+q,b])+bez([b,a+u*.6-q*.5,a+u*.3-q*.5,a])
    def motif(X,Y,S):
        shape(bez([(0,-1),(.10,-.8),(.26,-.62),(0,-.30)])+[(0,-1)],X,Y,S)
        for a,b,w in[((.02,-.28),(.46,-.72),.42),((.04,-.18),(.62,-.34),.36),((.04,-.04),(.60,.12),.40),((.03,.12),(.42,.52),.42),((.0,.25),(.20,.86),.36),((.30,-.62),(.56,-.92),.3),((.44,.2),(.72,.42),.34),((.52,-.22),(.80,-.12),.3)]:shape(leaf(a,b,w),X,Y,S)
        shape(leaf((0,.30),(0,1.0),.18),X,Y,S);shape(bez([(0,-.24),(.16,-.2),(.16,.12),(0,.16)]),X,Y,S,0);shape(bez([(0,-.16),(.09,-.13),(.09,.06),(0,.09)]),X,Y,S)
    for X,Y in((512,512),(1536,512),(1024,1536),(0,1536)):motif(X,Y,330)
    for X,Y in((1024,512),(0,512),(512,1536),(1536,1536)):motif(X,Y,120)
    k=np.asarray(im.filter(ImageFilter.GaussianBlur(2)).resize((n,n),Image.LANCZOS)).astype(float)/255;y,x=np.mgrid[0:n,0:n];f=noise(n,.6,50);lin=.5+.5*np.sin(y/n*2*np.pi*256);c=.84+.085*k+.03*(f-.5)-.02*lin*(1-k);save('paper',np.stack([c+.01*k,c,c-.03*k],2),nd.gaussian_filter(k,1.6,mode='wrap')*2.6+f*.25+lin*.12*(1-k),.74-.34*k+.08*f,1.1)
def weave():
    n=512;y,x=np.mgrid[0:n,0:n];u,v=x/n*64,y/n*64;o=((u.astype(int)+v.astype(int))%2)==0;a=np.sin((u%1)*np.pi);b=np.sin((v%1)*np.pi);h=np.where(o,b*(.6+.4*a),a*(.6+.4*b));f=noise(n,.6,60);c=(.70+.26*h)*(.93+.12*f);save('weave',c,h*1.6+f*.5,np.full((n,n),.93),1.0)
def metal():
    n=512;a=noise(n,.5,70,1,30);b=noise(n,1.6,71);s=smooth(.86,1,noise(n,.8,72));save('metal',.90+.06*a-.05*b-.05*s,a*.35+s*.4,.24+.16*a+.22*b,1.0)
def hexa():
    n=1024;y,x=np.mgrid[0:n,0:n].astype(float);a,b=7,4;sx=a*np.sqrt(3);sy=b*3.0;X=x/n*sx;Y=y/n*sy;q=(np.sqrt(3)/3*X-1/3*Y);r=2/3*Y;cx,cz=q,r;cy=-cx-cz;rx,ry,rz=np.round(cx),np.round(cy),np.round(cz);dx,dy,dz=abs(rx-cx),abs(ry-cy),abs(rz-cz)
    m=(dx>dy)&(dx>dz);rx=np.where(m,-ry-rz,rx);m2=~m&(dy>dz);ry=np.where(m2,-rx-rz,ry);rz=np.where(~m&~m2,-rx-ry,rz);px=np.sqrt(3)*(rx+rz/2);py=1.5*rz;ux,uy=X-px,Y-py;e=np.sqrt(3)/2-np.maximum(np.maximum(abs(ux),abs(ux/2+uy*np.sqrt(3)/2)),abs(ux/2-uy*np.sqrt(3)/2));e=e*n/sx
    row=np.mod(rz.astype(int),2*b);col=np.mod(np.round(px/np.sqrt(3)*2).astype(int),2*a);idx=(row%8)*14+col;R=np.random.default_rng(80);kind=R.permutation(np.r_[np.zeros(76,int),np.ones(22,int),np.full(14,2)])[idx%112];tone=R.uniform(.93,1.04,112)[idx%112]
    W=marble(n,60,0);B=marble(n,70,1);G=marble(n,20,0)*np.array([.80,.70,.52]);c=np.where((kind==0)[...,None],W,np.where((kind==1)[...,None],B*1.5+.05,G))*tone[...,None];tx=R.uniform(-1,1,112)[idx%112];ty=R.uniform(-1,1,112)[idx%112];g=e<3.2;c=np.where(g[...,None],np.array([.74,.60,.34]),c);h=np.where(g,.4,bevel(e-3,5)*1.4+noise(n,2.2,81)*1.1+(ux*tx+uy*ty)*.5);save('hexa',c,h,np.where(g,.28,.10+.06*noise(n,1.2,82)),1.0)
for f in(hexa,plaster,ceil,tile,checker,terra,planks,herring,wood,carpet,paper,weave,metal):
    if not ONLY or f.__name__ in ONLY:f()
