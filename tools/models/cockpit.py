# the cockpit of Highway Rush: takes the owner's picture apart into a dashboard, a steering wheel and a mask of what has the car's colour
import sys,numpy as np
from PIL import Image,ImageDraw,ImageFilter
SRC,OUT=sys.argv[1:3];im=Image.open(SRC).convert('RGB');A=np.asarray(im).astype(float);H,W=A.shape[:2];S=3
def mask(ps,soft=0,size=(W,H),off=(0,0)):
    m=Image.new('L',(size[0]*S,size[1]*S),0);d=ImageDraw.Draw(m)
    for p in ps:d.polygon([((x-off[0])*S,(y-off[1])*S) for x,y in p],fill=255)
    m=m.resize(size,Image.LANCZOS)
    if soft:m=m.filter(ImageFilter.GaussianBlur(soft))
    return np.asarray(m).astype(float)/255
def curve(p,n=8):
    o=[]
    for i in range(len(p)-1):
        a,b,c,d=p[max(0,i-1)],p[i],p[i+1],p[min(len(p)-1,i+2)]
        for k in range(n):
            t=k/n;o.append(tuple(.5*((2*b[j])+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t**3) for j in(0,1)))
    return o+[p[-1]]
loop=lambda p,n=8:curve([*p,p[0]],n)
cx,cy,R0,R1=852,755,229,273.5;Y,X=np.mgrid[0:H,0:W];dx,dy=X-cx,Y-cy;rr=np.hypot(dx,dy)
# ---------------------------------------------------------------- the wheel
hub=loop([(757,697),(800,685),(852,683),(905,685),(938,700),(953,732),(957,785),(946,832),(915,862),(890,872),(852,874),(812,872),(790,862),(756,830),(742,785),(745,732)])
left=[(585,690),(632,684),(640,704),(662,717),(752,713),(752,832),(700,822),(642,813),(640,848),(600,850)];right=[(1118,690),(1072,684),(1064,704),(1042,717),(944,713),(946,832),(1008,820),(1060,811),(1064,848),(1104,850)]
vee=[(749,826),(949,826),(902,941),(893,992),(812,992),(797,941)]
N=560;c=N/2;wy,wx=np.mgrid[0:N,0:N];wr=np.hypot(wx-c,wy-c);th=np.arctan2(wx-c,wy-c)  # 0 = straight down
def pick(img,x,y):
    x=np.clip(x,0,img.shape[1]-1.001);y=np.clip(y,0,img.shape[0]-1.001);i,j=y.astype(int),x.astype(int);u,v=(y-i)[...,None],(x-j)[...,None];return (img[i,j]*(1-u)+img[i+1,j]*u)*(1-v)+(img[i,j+1]*(1-u)+img[i+1,j+1]*u)*v
sx,sy=wx-c+cx,wy-c+cy;lim=np.arccos(np.clip((938-cy)/np.maximum(wr,1),-1,1));ref=np.where(np.abs(th)<lim,np.sign(th+1e-9)*(2*lim-np.abs(th)),th);ring=wr>R0-8
sx=np.where(ring,cx+wr*np.sin(ref),sx);sy=np.where(ring,cy+wr*np.cos(ref),np.minimum(sy,937));wheel=pick(A,sx,sy)
# where the dials stood in front of the rim, leather from further up takes their place
for qx,qy,qr,sg in((711,634,80,1),(973,632,86,-1)):
    m=np.clip((qr-np.hypot(wx-c+cx-qx,wy-c+cy-qy))/6,0,1)*(wr>R0-6);a9=np.arctan2(wx-c,c-wy)+sg*np.radians(47);v=pick(A,cx+wr*np.sin(a9),cy-wr*np.cos(a9));wheel=wheel*(1-m[...,None])+v*m[...,None]
sh=np.clip((wy-c-(937-cy))/40,0,1)*(~ring);wheel*=(1-.55*sh)[...,None]
mx9,mn9=wheel.max(-1),wheel.min(-1);pu=((wheel[...,2]>wheel[...,1]*1.35)&(mx9-mn9>26))[...,None];wheel=np.where(pu,mn9[...,None]*1.15,wheel)
wm=np.maximum.reduce([np.clip((R1-wr)/1.5+.5,0,1)*np.clip((wr-R0)/1.5+.5,0,1),mask([hub,left,right,vee],0,(N,N),(cx-c,cy-c))*(wr<R0+6)])
Image.fromarray(np.dstack([wheel,wm*255]).clip(0,255).astype('uint8'),'RGBA').save(OUT+'/wheel.webp',quality=88,method=6)
# ---------------------------------------------------------------- the dashboard behind it: first take the buttons away
B=A.copy();rng=np.random.default_rng(3)
def between(x0,x1,y0,y1,l=(0,0),r=(0,0),slope=0):
    for y in range(y0,y1):
        a=B[y,l[0]:l[1]].mean(0) if l[1]>l[0] else None;yy=min(H-1,max(0,int(round(y+slope*(x1-x0)))));b=B[yy,r[0]:r[1]].mean(0) if r[1]>r[0] else None
        a=b if a is None else a;b=a if b is None else b;t=np.linspace(0,1,x1-x0)[:,None];B[y,x0:x1]=a*(1-t)+b*t
between(238,374,566,820,l=(228,236),r=(374,379));between(56,216,566,820,l=(44,54),r=(218,226));between(400,507,536,606,l=(390,398),r=(507,512))
def membrane(m):# a smooth skin over what is taken away
    ys,xs=np.nonzero(m);y0,y1,x0,x1=ys.min()-2,min(H,ys.max()+3),max(0,xs.min()-2),xs.max()+3;w=B[y0:y1,x0:x1].copy();k=m[y0:y1,x0:x1];w[k]=w[~k].mean(0)
    for n in range(1800):
        p=np.pad(w,((1,1),(1,1),(0,0)),'edge');w=np.where(k[...,None],(p[:-2,1:-1]+p[2:,1:-1]+p[1:-1,:-2]+p[1:-1,2:])/4,w)
    B[y0:y1,x0:x1]=w+k[...,None]*rng.normal(0,.5,w.shape[:2]+(1,))
between(18,206,826,912,l=(2,14),r=(208,222));between(234,372,816,834,l=(222,232));B[690:752,400:509]=[8,9,13];z=np.zeros((H,W),bool);z[746:822,403:508]=True;membrane(z)
# the middle of the car: the frame of the screen, and the silver edge of the console that ran under the gear buttons
d9=Image.fromarray(B.clip(0,255).astype('uint8')).resize((W*S,H*S),Image.LANCZOS);d=ImageDraw.Draw(d9);P=lambda l:[(x*S,y*S) for x,y in l]
d.rounded_rectangle([394*S,604*S,660*S,752*S],14*S,fill=(7,8,12),outline=(70,76,92),width=2*S)
B=np.asarray(d9.resize((W,H),Image.LANCZOS)).astype(float)
# the arrow button over the door: the door runs on along its own edge
E=lambda x:693+(x-1400)*.6815;q=mask([[(1378,684),(1546,684),(1546,838),(1378,838)]])>.5
yy,xx=np.nonzero(q);v=yy-E(xx);xa,xb=1374.,1550.;t=((xx-xa)/(xb-xa))[:,None];p1=pick(B,np.full(len(xx),xa),E(xa)+v);p2=pick(B,np.full(len(xx),xb),np.minimum(E(xb)+v,H-2));t=np.where((E(xb)+v>H-3)[:,None],0,t);t=np.where((E(xa)+v<560)[:,None],1,t);B[yy,xx]=p1*(1-t)+p2*t+rng.normal(0,1.2,(len(xx),1))
# the mirror's corner under the indicator button
out=loop([(1206,468),(1212,450),(1230,437),(1262,429),(1300,427),(1350,430),(1400,436),(1440,443),(1474,452),(1493,468),(1500,498),(1497,536),(1486,558),(1466,572),(1436,579),(1400,582),(1350,584),(1300,582),(1276,574),(1249,560),(1236,527),(1220,500)]);inn=loop([(1266,470),(1273,452),(1290,440),(1330,438),(1400,444),(1450,451),(1478,461),(1491,478),(1493,502),(1488,536),(1477,557),(1458,570),(1420,576),(1350,579),(1300,578),(1281,569),(1271,548),(1265,510)]);glass=loop([(1274,470),(1282,453),(1297,444),(1340,443),(1400,449),(1450,456),(1474,465),(1484,481),(1486,502),(1480,532),(1470,552),(1454,564),(1418,571),(1350,574),(1302,573),(1287,565),(1278,547),(1272,510)])
near=np.clip((60-np.hypot(X-1463,Y-415))/4,0,1);mo,mi,mg=mask([out]),mask([inn]),mask([glass]);pur=np.array([92,38,226.])*(1.25-.5*np.clip((Y-430)/60,0,1))[...,None];k=(near*mo)[...,None];B=B*(1-k)+(pur*(1-mi[...,None])+np.array([8,9,12.])*mi[...,None])*k
# inside the wheel: the housing of the dials; under its rim: what lies just outside
ang=np.arctan2(dy,dx);rs=286.;outer=pick(B,cx+rs*np.cos(ang),np.minimum(cy+rs*np.sin(ang),H-2));zone=np.clip((284-rr)/3,0,1)[...,None];B=B*(1-zone)+outer*zone
face=np.array([9,11,16.])*np.clip(1.15-(Y-560)/420,.45,1.15)[...,None]+rng.normal(0,.35,(H,W,1));disk=np.clip((246-rr)/6,0,1)[...,None];B=B*(1-disk)+face*disk
g=mask([loop([(668,600),(740,556),(852,545),(964,556),(1036,600),(1046,700),(852,712),(658,700)])],3)[...,None];B=B*(1-g*disk)+np.array([12,15,22.])*g*disk
# ---------------------------------------------------------------- what one sees through, with 260 more rows above for the pillar
UP=260;top=curve([(158,479),(200,465),(250,452),(300,442),(350,436),(400,431.5),(450,428.5),(510,426.5),(600,424.5),(700,425),(800,427),(850,429),(900,431.5),(950,434),(1000,438),(1030,444),(1060,455.5),(1090,467),(1118,478.5)])
body=[(0,319),(12,327),(100,399.5),(150,433),(180,455),(197,463.5),*[p for p in top if p[0]>197],(1200,483),(1232,494),(1238,526),(1168,527),(1240,584),(1300,629),(1400,693),(1541,789),(1672,882),(1672,941),(0,941)]
post=lambda y:(1088+(400-y)*.2465,1107+(400-y)*.2785);a0,a1=post(-UP),post(480);pillar=[(a0[0],-UP),(a0[1],-UP),(a1[1]+3,480),(a1[0]-3,480)]
sup=[(1168,526),(1212,528),(1250,562),(1232,574),(1206,556)]
al=mask([[(x,y+UP) for x,y in p] for p in(body,pillar,sup,out)],0,(W,H+UP));hole=mask([[(x,y+UP) for x,y in p] for p in([(0,415),(41,440.5),(48,465),(0,464)],glass,)],0,(W,H+UP));scr=mask([[(402,617+UP),(652,617+UP),(652,742+UP),(402,742+UP)]],0,(W,H+UP))*np.pad(np.clip((rr-256)/2,0,1),((UP,0),(0,0)),constant_values=1);al=al*(1-hole)*(1-scr)
C=np.zeros((H+UP,W,3));C[UP:]=B;C[:UP]=[17,19,25];pm=mask([[(x,y+UP) for x,y in pillar]],0,(W,H+UP))
xl=(X[0][None]-(1088+(400-(np.arange(H+UP)-UP)[:,None])*.2465))/19;pc=np.array([14,16,22.])+np.array([40,48,66.])*np.exp(-((xl-.12)/.12)**2)[...,None]+np.array([22,26,36.])*np.exp(-((xl-.9)/.1)**2)[...,None];pm2=pm*(np.arange(H+UP)[:,None]<UP+470);C=C*(1-pm2[...,None])+pc*pm2[...,None]
r,g1,b=C[...,0],C[...,1],C[...,2];mx,mn=C.max(-1),C.min(-1);sat=(mx-mn)/np.maximum(mx,8);hue=(b>r)&(b>g1*1.6)&(r>g1*1.05);tint=np.clip((sat-.30)/.2,0,1)*hue*np.clip((mx-28)/40,0,1)
tm=mask([[(x,y+UP) for x,y in p] for p in([*top,(1118,482),(1080,480),(900,470),(640,461),(400,463),(230,474),(158,482)],out,[(0,606),(400,606),(400,662),(0,662)],[(1080,630),(1180,630),(1180,665),(1080,665)],[(1120,670),(1540,941),(1470,941),(1120,712)])],2,(W,H+UP));tint=np.asarray(Image.fromarray((tint*tm*255).clip(0,255).astype('uint8')).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1))).astype(float)/255*np.clip((mx-18)/22,0,1)
Image.fromarray(np.dstack([C,al*255]).clip(0,255).astype('uint8'),'RGBA').save(OUT+'/dash.webp',quality=88,method=6);Image.fromarray((tint*255).astype('uint8')).save(OUT+'/tint.webp',quality=80,method=6)
# a look at the result
bg=np.zeros_like(C)+[120,170,120];v=C*al[...,None]+bg*(1-al[...,None]);v=Image.fromarray(v.clip(0,255).astype('uint8'));v.save(OUT+'/see0.png');wi=Image.open(OUT+'/wheel.webp').convert('RGBA');v.paste(wi,(cx-280,cy-280+UP),wi);v.save(OUT+'/see1.png');v2=Image.open(OUT+'/see0.png');w2=wi.rotate(-70,Image.BICUBIC);v2.paste(w2,(cx-280,cy-280+UP),w2);v2.save(OUT+'/see2.png')
