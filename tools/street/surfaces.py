# Makes the surfaces of Highway Rush from numbers. _c: colour. _n: which way the surface faces (red, green), how rough it is (blue).
# _e: the light in the windows at night. All repeat without a seam. A house front is 4 windows wide and 4 floors high. python3 surfaces.py <folder> [name ...]
import sys,os,numpy as np
from PIL import Image,ImageFilter,ImageDraw
from scipy import ndimage as nd
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','rooms'))
OUT=sys.argv[1];ONLY=sys.argv[2:]
def noise(n,beta,seed,ax=1,ay=1,lo=0):
    r=np.random.default_rng(seed);f=np.fft.fft2(r.standard_normal((n,n)));fy=np.fft.fftfreq(n)[:,None]*n*ay;fx=np.fft.fftfreq(n)[None]*n*ax;k=np.hypot(fx,fy);k[0,0]=1;a=k**(-beta);a[k<lo]=0;a[0,0]=0
    v=np.fft.ifft2(f*a).real;lo1,hi=np.percentile(v,[1,99]);return np.clip((v-lo1)/(hi-lo1),0,1)
def ss(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def blur(v,s):return nd.gaussian_filter(v,s,mode='wrap')
def save(name,c,h,rough,k,q=86):
    if c.ndim==2:c=np.repeat(c[...,None],3,2)
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*k;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*k;l=np.sqrt(gx*gx+gy*gy+1);nn=np.stack([-gx/l*.5+.5,gy/l*.5+.5,np.clip(rough,0,1)],2)
    img=lambda a:Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1'));img(c).save(f'{OUT}/{name}_c.webp',quality=q,method=6);img(nn).save(f'{OUT}/{name}_n.webp',quality=q-2,method=6)
def cracks(n,seed,count,r):
    m=Image.new('L',(n*3,n*3));d=ImageDraw.Draw(m)
    for _ in range(count):
        x,y=r.uniform(0,n),r.uniform(0,n);a=r.uniform(0,6.3)
        for _ in range(int(r.integers(30,110))):
            a+=r.normal(0,.35);nx,ny=x+np.cos(a)*7,y+np.sin(a)*7
            for i in (0,1,2):
                for j in (0,1,2):d.line([(x+i*n,y+j*n),(nx+i*n,ny+j*n)],fill=255,width=int(r.integers(1,4)))
            x,y=nx,ny
    return np.asarray(m,float)[n:2*n,n:2*n]/255
def asphalt():
    n=1024;r=np.random.default_rng(3);p=r.uniform(0,n,(30000,2));from scipy.spatial import cKDTree;t=cKDTree(p,boxsize=n);y,x=np.mgrid[0:n,0:n];dd,ii=t.query(np.stack([x.ravel()+.5,y.ravel()+.5],1)%n,k=2);d1=dd[:,0].reshape(n,n);e=(dd[:,1]-dd[:,0]).reshape(n,n);v=r.random(30000)[ii[:,0]].reshape(n,n)
    stone=ss(.3,1.6,e);big=noise(n,1.9,4);mid=noise(n,1.2,5);wear=ss(.45,.85,noise(n,2.3,6,1,1));cr=blur(cracks(n,1,5,r),.7);tar=blur(cracks(n,2,2,r),3.2);tar=ss(.12,.4,tar)
    c=.235+.045*(v-.5)*1.5*stone+.045*(big-.5)+.03*(mid-.5)-.05*(1-stone);c+=np.where(v>.955,.055*stone,0);c+=wear*.03;c-=cr*.13;c=c*(1-tar*.42);h=stone*(1.1+v*1.3)-cr*5+mid*1.0;h=h*(1-tar*.85)+tar*2
    rough=.90-.10*wear-.06*(v>.8)-tar*.38+cr*.05;save('asphalt',np.stack([c*1.0,c*1.0,c*1.025],2),h,rough,.85)
def paver():
    n=1024;y,x=np.mgrid[0:n,0:n];s=n//4;hs=s//2;row=y//hs;xs=(x+(row%2)*hs)%n;col=xs//s;lx,ly=xs%s,y%hs;e=np.minimum(np.minimum(lx,s-1-lx),np.minimum(ly,hs-1-ly)).astype(float);r=np.random.default_rng(8);v=r.uniform(-1,1,(8,4))[row,col];tx=r.uniform(-1,1,(8,4))[row,col];ty=r.uniform(-1,1,(8,4))[row,col];g=ss(2,7,e);a=noise(n,.7,9);b=noise(n,1.8,10);sp=noise(n,.15,11);stain=ss(.72,.95,noise(n,1.9,12))
    c=.60+.045*v+.09*(a-.5)+.07*(b-.5)+np.where(sp>.93,-.10,0)-stain*.10;c=np.where(g<1,c*(.42+.58*g),c);h=g*7+a*1.4+(lx/s*tx+ly/hs*ty)*2.2-(sp>.95)*1.2;tint=np.stack([c*1.02,c*1.0,c*.955],2);tint[...,1]+=(1-g)*.02*ss(.5,.8,b);save('paver',tint,h,.80+.12*a-.10*stain,.8)
def rects(n):y,x=np.mgrid[0:n,0:n];c=n//4;return x,y,c,x//c,y//c,(x%c)/c,(y%c)/c
def inside(u,v,a,b,w,h):return np.minimum(np.minimum(u-a,a+w-u),np.minimum(v-b,b+h-v))
# glass with a room behind it: dark, lighter at the ceiling, curtains or blinds, and a soft sky in it
def panes(n,u,v,i,j,G,seed,office=False):
    r=np.random.default_rng(seed);a,b,w,h=G;s=(u-a)/w;t=(v-b)/h;R=lambda lo=0,hi=1:r.uniform(lo,hi,(4,4))[j,i];depth=.10+.07*R();c=np.stack([depth*.92,depth*1.0,depth*1.10],2);c*=(1.25-.7*t)[...,None];sky=ss(.9,.0,t+.35*s+R(-.2,.3)+.08*(noise(n,1.5,seed)-.5));c+=np.stack([.16*sky,.22*sky,.29*sky],2)
    kind=R();cur=(kind>.38)&(kind<.80) if not office else kind>2;wd=.16+R()*.20;fold=.5+.5*np.sin(s*95+R()*9);m=cur&((s<wd)|(s>1-wd));k=.40+R()*.30;cc=np.stack([k*(.92+.1*R()),k*.90,k*(.78+.18*R())],2)*(.72+.28*fold)[...,None];c=np.where(m[...,None],cc,c);bl=(kind>=.80) if not office else kind>.52;drop=.25+R()*.65;m2=bl&(t<drop);slat=.62+.38*np.abs(np.sin(t*64));c=np.where(m2[...,None],np.stack([.56*slat,.56*slat,.53*slat],2),c);lit=R()
    warm=np.stack([np.ones_like(s)*1.0,.70+.16*R(),.36+.34*R()],2);cool=np.array([.80,.92,1.0]);on=lit>(.52 if not office else .40);tone=np.where((R()>(.80 if not office else .35))[...,None],cool,warm);e=(.42+.58*(1-t))*(.65+.5*R());e*=1-.55*np.exp(-((s-.3-.4*R())**2)/.006)*(t>.45);E=tone*e[...,None];E=np.where(m[...,None],E*(.55+.30*fold)[...,None]*np.array([1,.86,.66]),E);E=np.where(m2[...,None],E*(.30+.5*slat)[...,None],E);return c,E*on[...,None]
def frontage(name,wall,G,frame,sill=True,office=False,recess=26,bars=((.5,0),),seed=1,k=.55,q=86):
    n=1024;x,y,c0,i,j,u,v=rects(n);C,H,Ro=wall(n,x,y,u,v);px=n/4;d=inside(u,v,*G)*px;fw=frame[0]*px;glass=d>fw;rim=(d>0)&~glass;gc,E=panes(n,u,v,i,j,G,seed+50,office);bar=np.zeros((n,n),bool);a,b,w,h=G
    for bx,by in bars:
        if bx:bar|=np.abs(u-(a+w*bx))*px<fw*.45
        if by:bar|=np.abs(v-(b+h*by))*px<fw*.45
    fr=rim|(bar&(d>0));fc=np.array(frame[1]);lip=.86+.14*ss(0,fw,d);top=np.clip((v-b)*px/(recess*1.6),0,1);side=np.clip((u-a)*px/(recess*.8),0,1);shade=(.38+.62*ss(0,1,top))*(.66+.34*ss(0,1,side));out=C*1.0
    if sill:
        sl=(np.abs(u-(a+w/2))<w/2+.035)&(v>b+h-.004)&(v<b+h+.045);out=np.where(sl[...,None],np.array([.80,.79,.75])*(.9+.1*noise(n,1,seed+9))[...,None],out);under=(np.abs(u-(a+w/2))<w/2+.03)*ss(.16,.0,v-(b+h+.045))*(v>b+h+.045);str1=noise(n,1.1,seed+3,1,14);out=out*(1-under*(.20+.34*str1))[...,None];H=np.where(sl,H.max()+9,H)
    ao=np.exp(-np.clip(-d,0,99)/7)*(d<=0);out=out*(1-.26*ao)[...,None];out=np.where(fr[...,None],fc*(lip*shade)[...,None],out);out=np.where((glass&~bar)[...,None],gc*(.45+.55*shade)[...,None],out);hh=np.where(d>0,H.min()-recess,H);hh=np.where(fr,H.min()-recess+7,hh);hh=blur(hh,.8);rough=np.where(glass&~bar,.045,np.where(fr,.42,Ro));save(name,out,hh,rough,k,q);E=np.where((glass&~bar)[...,None],E,0);gl=np.stack([blur(E[...,z],9) for z in range(3)],2)*.25;Image.fromarray((np.clip(np.where((glass&~bar)[...,None],E,gl*(d>-20)[...,None]*.6),0,1)*255).astype('u1')).resize((512,512),Image.LANCZOS).save(f'{OUT}/{name}_e.webp',quality=82,method=6)
def w_brick(n,x,y,u,v):
    bh,bw=n//64,n//16;row=y//bh;xs=(x+(row%2)*bw//2)%n;col=xs//bw;lx,ly=xs%bw,y%bh;e=np.minimum(np.minimum(lx,bw-1-lx),np.minimum(ly,bh-1-ly)).astype(float);r=np.random.default_rng(21);t=r.random((64,16))[row,col];t2=r.random((64,16))[row,col];g=ss(.6,2.4,e+.8*(noise(n,.6,22)-.5));a=noise(n,.8,23);b=noise(n,2,24);k=.80+.20*t-.22*(t2>.88)+.10*(a-.5)+.10*(b-.5);c=np.stack([k,k*(.965+.03*t2),k*(.94+.05*t2)],2);m=np.stack([.80+.08*a]*3,2)*np.array([.98,.96,.92]);grime=1-.16*ss(.55,.95,noise(n,1.7,25,1,5));return (np.where(g[...,None]>.5,c,m*.86)*(.72+.28*g[...,None]))*grime[...,None],g*4.5+a*1.6+t*1.2,.86+.1*a
def w_stucco(n,x,y,u,v):
    a=noise(n,.75,31);b=noise(n,1.9,32);s=noise(n,1.5,33,1,9);m=ss(.52,.92,noise(n,1.7,35,1,3));k=.90+.05*(a-.5)+.10*(b-.5)-.24*ss(.55,.95,s);k-=.14*np.exp(-np.minimum(v,1-v)*60);k-=.20*m*ss(.35,.9,noise(n,.8,36));return np.stack([k,k*.990+.004*m,k*.965],2),a*3.6+b*2,.90+.06*a
def w_panel(n,x,y,u,v):
    a=noise(n,.55,41);b=noise(n,2,42);s=noise(n,1.6,43,1,12);e=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v))*n/4;g=ss(1.5,4,e);r=np.random.default_rng(44).random((4,4))[y//(n//4),x//(n//4)];k=(.86+.06*r+.07*(a-.5)+.07*(b-.5)-.15*ss(.55,.95,s))*(.45+.55*g);return np.stack([k,k*.995,k*.98],2),g*7+a*1.6,.80+.12*a
def w_stone(n,x,y,u,v):
    bh,bw=n//16,n//8;row=y//bh;xs=(x+(row%2)*bw//2)%n;col=xs//bw;e=np.minimum(np.minimum(xs%bw,bw-1-xs%bw),np.minimum(y%bh,bh-1-y%bh)).astype(float);t=np.random.default_rng(51).random((16,8))[row,col];g=ss(1,4,e);a=noise(n,1.0,52);b=noise(n,1.6,53,1,2);vein=np.abs(noise(n,1.8,54)-.5);k=(.82+.10*t+.08*(a-.5)+.06*(b-.5)-.10*np.exp(-vein*40))*(.55+.45*g);return np.stack([k,k*.985,k*.95],2),g*5+a*1.3,.55+.2*a
def w_metal(n,x,y,u,v):
    a=noise(n,1.4,61,.2,3);e=np.minimum(v,1-v)*n/4;g=ss(1.5,3,e);k=(.50+.05*(a-.5))*(.5+.5*g);return np.stack([k*.96,k,k*1.04],2),g*4+a*.6,.34+.1*a
def fronts():
    frontage('brick',w_brick,(.27,.20,.46,.60),(.030,(.90,.89,.85)),seed=1,bars=((.5,0),(0,.42)));frontage('stucco',w_stucco,(.17,.22,.66,.54),(.026,(.22,.24,.27)),seed=2,bars=((.5,0),));frontage('panel',w_panel,(.03,.26,.94,.50),(.020,(.16,.18,.20)),seed=3,bars=((.25,0),(.5,0),(.75,0)),office=True,recess=20)
    frontage('stone',w_stone,(.25,.10,.50,.78),(.024,(.20,.19,.18)),seed=4,bars=((.5,0),(0,.75)));frontage('glass',w_metal,(.012,.03,.976,.90),(.012,(.30,.33,.36)),sill=False,office=True,recess=7,bars=((.5,0),(0,.72)),seed=5,k=.4)
def grassy():
    n=1024;a=noise(n,.5,71);b=noise(n,1.6,72);f=noise(n,.9,73,1,2.2);k=.62+.38*f;c=np.stack([(.27+.09*b)*k,(.315+.07*b)*k,(.145+.04*a)*k],2)*(.8+.4*a)[...,None];save('grass',c,f*5+a*3,.93+.05*a,.7,82)
def shopin():
    # four shop fronts of an ordinary street: cloth, groceries with sacks, a shutter half down, a closed shutter. Dim inside, as by day
    n=512;W,H=n*4,n;r=np.random.default_rng(19);big=np.zeros((H,W,3));yy,xx=np.mgrid[0:H,0:n].astype(float);u=xx/n;v=yy/n;depth=np.clip(np.minimum(np.minimum(u,1-u)*3.2,np.minimum(v*3.4,(1-v)*2.6)),0,1);room=(.055+.13*depth)*(1.15-.55*v);base=np.stack([room*1.12,room*.98,room*.80],2)
    def shutter(top,bottom):
        k=n/26;rib=.5+.5*np.cos((yy%k)/k*2*np.pi);a=noise(n,1.5,81,1,4);rust=ss(.68,.95,noise(n,1.4,82,1,5));c=.34+.13*rib+.10*(a-.5);col=np.stack([c*.92,c*.98,c*1.02],2);col=col*(1-rust[...,None]*.55)+np.array([.26,.14,.08])*rust[...,None]*.6;col*=(.72+.28*np.minimum(1,np.minimum(u,1-u)*14))[...,None];m=(v>top)&(v<bottom);return col,m
    for b in range(4):
        im=base.copy();img=Image.fromarray((np.clip(im,0,1)*255).astype('u1'));d=ImageDraw.Draw(img,'RGBA');dim=lambda c,k:tuple(int(max(0,min(255,(z*.55+np.mean(c)*.45)*k))) for z in c)
        for q in (.3,.7):d.rounded_rectangle([n*q-46,34,n*q+46,42],3,fill=(228,232,226))
        if b==0:
            for row in range(3):
                Y=96+row*92;d.line([(30,Y-6),(n-30,Y-6)],fill=(96,92,86),width=3);x=36
                while x<n-60:
                    w=int(r.integers(16,34));h=int(r.integers(58,82));c=dim(r.integers(40,220,3),.42+.10*row);d.polygon([(x+w*.2,Y),(x+w*.8,Y),(x+w,Y+h),(x,Y+h)],fill=c);
                    for f in range(3):d.line([(x+w*(.3+.2*f),Y+6),(x+w*(.25+.25*f),Y+h)],fill=(0,0,0,60),width=2)
                    x+=w-int(r.integers(2,9))
            d.rectangle([20,392,n-20,n],fill=(46,36,28));d.rectangle([14,384,n-14,398],fill=(112,92,70))
        elif b==1:
            for s in range(4):
                Y=120+s*62;d.rectangle([26,Y,n-26,Y+5],fill=(70,56,42));x=30
                while x<n-46:
                    w=int(r.integers(13,30));h=int(r.integers(26,48));c=dim(r.integers(50,215,3),.50);d.rectangle([x,Y-h,x+w-2,Y],fill=c);d.rectangle([x,Y-h,x+w-2,Y-h+int(h*.3)],fill=(0,0,0,50));d.line([(x+2,Y-h),(x+2,Y)],fill=(255,255,255,34),width=2);x+=w
            for k in range(22):x=30+k*21;L=int(r.integers(30,78));d.line([(x,44),(x,44+L)],fill=(120,116,104),width=1);d.rounded_rectangle([x-7,52,x+7,44+L],3,fill=dim(r.integers(60,215,3),.55))
            for k in range(7):x=14+k*70;d.ellipse([x,396,x+76,500],fill=(120,106,82));d.ellipse([x+10,392,x+66,424],fill=dim([(214,186,120),(170,120,70),(205,196,170),(150,70,50)][k%4],.62))
        elif b==2:
            for s in range(3):
                Y=250+s*56;d.rectangle([26,Y,n-26,Y+5],fill=(66,54,42));x=30
                while x<n-46:w=int(r.integers(14,36));h=int(r.integers(20,44));d.rectangle([x,Y-h,x+w-3,Y],fill=dim(r.integers(50,200,3),.45));x+=w
            d.rectangle([40,404,n-40,n],fill=(58,48,38));d.rectangle([34,396,n-34,408],fill=(126,112,92))
        a=np.asarray(img.filter(ImageFilter.GaussianBlur(1.1)),float)/255
        if b in(2,3):
            c,m=shutter(.0,.40 if b==2 else 1.0);a=np.where(m[...,None],c,a);sh=ss(.52,.40,v)*(v>.40) if b==2 else 0;a=a*(1-.6*np.asarray(sh)[...,None]) if b==2 else a
            if b==3:lk=np.hypot(u-.5,(v-.93)*1)<.02;a=np.where(lk[...,None],.62,a)
        g=.965+.07*(noise(n,.4,90+b)-.5);a=a*g[...,None];dirt=ss(.80,1,v)*.35;a=a*(1-dirt)[...,None];fr=(np.minimum(u,1-u)*n<9)|(v*n<7);a=np.where(fr[...,None],np.array([.20,.21,.22]),a);big[:,b*n:(b+1)*n]=a
    Image.fromarray((np.clip(big,0,1)*255).astype('u1')).save(f'{OUT}/shop.webp',quality=86,method=6)
ALL=dict(asphalt=asphalt,paver=paver,fronts=fronts,grass=grassy,shop=shopin)
for k,f in ALL.items():
    if not ONLY or k in ONLY:f()
