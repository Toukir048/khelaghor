# clothes and skin of the people: recolours the Rocketbox pictures by where on the body a point lies, and packs one picture per person
import json,sys,glob,numpy as np
from PIL import Image,ImageFilter,ImageDraw
O=sys.argv[1];S=1024
def tex(n,k,s=S,m='RGB'):
    g=glob.glob(f'/tmp/find/g/Microsoft-Rocketbox/Assets/Avatars/*/{n}/Textures/*{k}_color.tga');return np.asarray(Image.open(g[0]).convert(m).resize((s,s),Image.LANCZOS)).astype(float)/255 if g else None
def pos(id,k):
    d=json.load(open(f'{O}/{id}_{k}.json'));P=np.array(d['p']).reshape(-1,3);U=np.array(d['u']).reshape(-1,2)%1.00001;M=np.zeros((S,S,3));H=np.zeros((S,S),bool)
    for a,b,c in np.array(d['i']).reshape(-1,3):
        t=U[[a,b,c]]*S;x0,y0=np.floor(t.min(0)-1).astype(int).clip(0);x1,y1=np.ceil(t.max(0)+1).astype(int).clip(0,S);q=(t[1,1]-t[2,1])*(t[0,0]-t[2,0])+(t[2,0]-t[1,0])*(t[0,1]-t[2,1])
        if abs(q)<1e-9 or x1<=x0 or y1<=y0:continue
        X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5);A=((t[1,1]-t[2,1])*(X-t[2,0])+(t[2,0]-t[1,0])*(Y-t[2,1]))/q;B=((t[2,1]-t[0,1])*(X-t[2,0])+(t[0,0]-t[2,0])*(Y-t[2,1]))/q;C=1-A-B;w=(A>-.08)&(B>-.08)&(C>-.08);M[y0:y1,x0:x1][w]=(A[...,None]*P[a]+B[...,None]*P[b]+C[...,None]*P[c])[w];H[y0:y1,x0:x1]|=w
    return M,H
lum=lambda a:a@[.3,.59,.11]
hexc=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)])/255
blur=lambda a,r:np.asarray(Image.fromarray((a.clip(0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float)/255
def cloth(a,mask,col,flat=0,con=.9,pat=0):
    l=lum(a)
    if pat:l=l*(1-pat)+blur(l,pat*22)*pat
    m=np.median(l[mask]) if mask.any() else .5;k=(1+(l/max(m,.02)-1)*con*min(1,max(m,.12)/.35)).clip(.35,1.45);k=k[...,None];r=hexc(col)*k;a[mask]=r[mask].clip(0,1)
def skin(a,mask,tone,mix=.8):
    l=lum(a);m=np.median(l[mask]);r=a/np.median(a[mask],0)*hexc(tone);a[mask]=(a*(1-mix)+r*mix)[mask].clip(0,1)
def isskin(a):
    r,g,b=a[...,0],a[...,1],a[...,2];return (r>.36)&(r>g*1.13)&(g>b*1.02)&(r-b>.12)
TONE=dict(student='#c08e68',driver='#a87650',shop='#a5754f',puller='#8a5a3a',girl='#c4946c',lady='#c39068',police='#9c6c48',office='#b9875f',burqa='#b98a64',hoodie='#a57650')
SRC=dict(student=('Male_Adult_16','Medical_Male_01'),driver=('Pilot_Male_03','Police_Male_07'),shop=('Male_Adult_15',)*2,puller=('Male_Adult_01','Male_Adult_07'),girl=('Female_Adult_06','Medical_Female_02'),lady=('Female_Adult_06','Medical_Female_01'),police=('Police_Male_01',)*2,office=('Business_Male_06',)*2,burqa=('Female_Adult_10',)*2,hoodie=('Male_Adult_17',)*2)
rng=np.random.default_rng(4)
def strip(id):
    W=np.zeros((128,1024,3));y,x=np.mgrid[0:128,0:128]/128
    a=np.ones((128,128,3))*hexc('#1d55a8');f=lambda t,n,w:(np.abs((t*n)%1-.5)<w)
    for t in(x*1,y*1):
        a[f(t,8,.13)]=a[f(t,8,.13)]*.55;a[f(t+.06,8,.04)]=a[f(t+.06,8,.04)]*.4+hexc('#9cc4ee')*.6
    W[:,0:128]=a*(1+.05*rng.normal(size=(128,128,1)))
    W[:,128:256]=hexc('#17181b')*(1+.10*rng.normal(size=(128,128,1)));W[60:64,128:256]*=1.8
    h=np.repeat(rng.normal(size=(1,128,1)),128,0);W[:,256:384]=hexc('#1a1412')*(1+.28*h)
    o=hexc('#eceaf4' if id=='girl' else '#f3e9e4');fo=np.sin(x*31+np.sin(y*5)*1.4)*.07+np.sin(x*73)*.03;W[:,384:512]=o*(1+fo[...,None]);W[[4,5,122,123],384:512]*=.8
    for i in range(4,8):W[:,i*128:(i+1)*128]=.5
    return W.clip(0,1)
for id,(bn,hn) in SRC.items():
    a=tex(bn,'body');P,H=pos(id,'body');X,Y,Z=np.abs(P[...,0]),P[...,1],P[...,2];sk=isskin(a)&H;sk=np.asarray(Image.fromarray((sk*255).astype('uint8')).filter(ImageFilter.MedianFilter(7)))>127;tone=TONE[id];hand=H&(X>.50)
    if bn=='Female_Adult_06':sk=sk&(((X>.47)&(a[...,0]>a[...,1]*1.27))|((Y<.12)&(a[...,0]>a[...,1]*1.27)))
    if bn=='Male_Adult_15':sk=sk&((X>.52)|(Y<.12))
    cl=H&~sk
    if id=='student':
        t=cl&(Y>.93)&~hand;cloth(a,t,'#e9ebf2',con=.55,pat=.55);cloth(a,cl&(Y<=.93)&(Y>.075),'#33486c',con=.8)
        f=cl&(Y<=.075);a[f]=(.93-.25*(1-lum(a)[f].clip(0,1)))[:,None]
    if id=='driver':
        t=cl&(Y>1.0)&~hand;ep=t&(lum(a)<.3);cloth(a,t&~ep,'#6f9be0',con=.9);b=cl&(Y<=1.0)&(Y>.10);cloth(a,b,'#263250',con=.8)
    if id=='shop':cloth(a,cl&(Y>.30)&~hand,'#dcc6a2',con=.22);cloth(a,cl&(Y<=.30)&(Y>.09),'#8a5f42',con=.4)
    if id=='puller':
        t=cl&(Y>.93)&~hand;cloth(a,t,'#b8432f',con=.45,pat=.85);b=H&(Y<=.95)&(Y>.42)&(X<.36);cloth(a,b,'#7d5a98',con=.8,pat=.2);f=H&(Y<.115);a[f]=hexc(tone)*(.8+.35*lum(a)[f])[:,None];so=H&(Y<.035);a[so]=hexc('#2a211c')
    if id in('girl','lady'):
        sl=cl&(X>.215);k=cl&~sl&(Y>.44);tr=cl&(Y<=.44)&(Y>.10);sh=cl&(Y<=.10)
        if id=='girl':cloth(a,k,'#d5d6f0',con=.75);cloth(a,sl|(cl&(Y>1.30)),'#1f49b4',con=.9);cloth(a,tr,'#1f49b4',con=.9);cloth(a,sh,'#e8e8ec',con=.5)
        else:cloth(a,k|sl,'#d95590',con=.85);cloth(a,tr,'#ece6e0',con=.6);hem=k&(Y<.475);a[hem]=a[hem]*.75+.2
    if id=='police':
        d=H&(X<.48)&(X>.19)&(Y>1.05)&((np.abs(a[...,2]-a[...,0]-.18)>.13)|(lum(a)>.52)|(lum(a)<.16));d=blur(d.astype(float),8)>.05;d&=H&(X<.48)&(X>.19)&(Y>1.05);cloth(a,d,'#4f7093',con=.1,pat=1)
    s2=sk&~((id=='puller')&(Y>.42)&(Y<.95)&(X<.35));skin(a,s2 if s2.any() else hand,tone)
    h=tex(hn,'head');fc=np.zeros((S,S),bool);fc[:int(S*.74)]=True;hs=fc&isskin(h)&(lum(h)>.22);skin(h,hs,tone,.78)
    if hn!='Male_Adult_15' and id not in('police','burqa'):
        hr=fc&~hs&(lum(h)>.02);h[hr]=h[hr]*.62
    if id=='puller':# a short beard
        HP,HH=pos(id,'head');fy=HP[...,1];ey=json.load(open(f'{O}/{id}_head.json'));x,y,z=np.abs(HP[...,0]),HP[...,1],HP[...,2];top=y[HH].max();e=top-.135;d=HH&hs&(y<e-.052)&(y>e-.118)&(z>-.045);lips=(x<.026)&(np.abs(y-(e-.072))<.010);ck=(y>e-.075)&(x>.032)&(x<.052)&(z>.04);k=(d&~lips&~ck).astype(float);k=blur(k,4)*(.62+.25*rng.random((S,S)));h=h*(1-k[...,None])+hexc('#1c1310')*k[...,None]
    A=np.zeros((768,1024,4));A[...,3]=1
    rs=lambda v,w,hh:np.asarray(Image.fromarray((v.clip(0,1)*255).round().astype('uint8')).resize((w,hh),Image.LANCZOS)).astype(float)/255
    # spread the colours a little past their edges, so nothing dark shows at the seams
    bad=~H;fill=a.copy()
    for r in(3,6,12):
        w=blur(H.astype(float),r)[...,None];v=blur(a*H[...,None],r)/np.maximum(w,.02);u=bad&(w[...,0]>.03);fill[u]=v[u];bad&=~u
    A[:640,:640,:3]=rs(fill,640,640);A[:384,640:,:3]=rs(h,384,384);o=tex(hn,'opacity',S,'RGBA')
    if o is not None:
        if id not in('burqa',):o[...,:3]*=.6
        q=np.asarray(Image.fromarray((o*255).astype('uint8'),'RGBA').resize((384,256),Image.LANCZOS)).astype(float)/255;q[...,3]=(q[...,3]*1.5).clip(0,1);A[384:640,640:]=q
    A[640:,:,:3]=strip(id);Image.fromarray((A*255).clip(0,255).astype('uint8'),'RGBA').save(f'{O}/{id}.webp',quality=82,method=6)
