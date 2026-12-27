from cloth import *
from hair import HAIR
import struct,json,sys,os,time
BONES=['hips','spine','chest','neck','head','uarmL','farmL','handL','uarmR','farmR','handR','thighL','shinL','footL','thighR','shinR','footR']
PAR=[-1,0,1,2,3,2,5,6,2,8,9,0,11,12,0,14,15];m=v(-1,1,1)
JP=[J['hips'],J['spine'],J['chest'],J['neck'],J['head'],SH,EL,WR,SH*m,EL*m,WR*m,HP,KN,AN,HP*m,KN*m,AN*m]
ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def weights(P,kind):
    W=np.zeros((len(P),17));x,y,z=P.T
    if kind=='head':W[:,4]=1;return W
    if kind=='hair':
        t=ss(y,1.20,1.36);W[:,4]=.35+.65*t;W[:,2]=1-W[:,4];return W
    if kind=='back':W[:,2]=1;return W
    side=np.where(x>=0,1,-1);ax=np.abs(x);Q=np.stack([ax,y,z],1);d=(Q-SH)@D;off=np.linalg.norm((Q-SH)-d[:,None]*D,axis=1)
    arm=ss(d,-.030,.052)*(1-ss(off,.085,.14))*(y<1.40);arm=np.where((d>.13)&(off<.13),1.,arm)*(y>.72)
    if kind=='shoe' or kind=='bottom':arm=arm*0
    leg=1-ss(y,.79,.905);leg=np.where(arm>.5,0,leg*(1-arm))
    if kind=='kurta':leg*=.62
    if kind=='skirt':leg*=.72
    tor=np.clip(1-arm-leg,0,None)
    s1=ss(y,.93,1.04);s2=ss(y,1.05,1.18);n1=ss(y,1.265,1.32)*(ax<.10);h1=ss(y,1.335,1.375)
    W[:,0]=tor*(1-s1);W[:,1]=tor*s1*(1-s2);W[:,2]=tor*s1*s2*(1-n1);W[:,3]=tor*s1*s2*n1*(1-h1);W[:,4]=tor*s1*s2*n1*h1
    e=ss(d,.200,.262);h=ss(d,.415,.445);k=ss(y,.425,.505);a=ss(y,.075,.125)
    lr=ss(x,-.02,.02) if kind in('kurta','skirt','bottom') else (x>=0)*1.
    for S0,sel in((5,x>=0),(8,x<0)):
        W[:,S0]+=arm*(1-e)*sel;W[:,S0+1]+=arm*e*(1-h)*sel;W[:,S0+2]+=arm*h*sel
    if kind in('kurta','skirt'):k=k*0+1.;a=a*0+1.
    for S0,q in((11,lr),(14,1-lr)):
        W[:,S0]+=leg*k*q;W[:,S0+1]+=leg*(1-k)*a*q;W[:,S0+2]+=leg*(1-k)*(1-a)*q
    return W/W.sum(1,keepdims=True)
def regions(P,F,N,kind):
    c=P[F].mean(1);nz=N[F].mean(1)[:,2];ax=np.abs(c[:,0]);Q=np.stack([ax,c[:,1],c[:,2]],1);d=(Q-SH)@D;off=np.linalg.norm((Q-SH)-d[:,None]*D,axis=1)
    arm=(d>.035)&(off<.10)&(c[:,1]>.72)
    if kind in('bottom','shoe'):arm&=False
    leg=(c[:,1]<.80)&~arm if kind!='kurta' and kind!='skirt' else arm&False
    r=np.where(nz>=0,0,1);r[leg]=3;r[arm]=2;return r
def uvs(P,r):
    x,y,z=P.T;ax=np.abs(x);U=np.zeros((len(P),2));f=r<2
    U[f,0]=.25+x[f]*np.where(r[f]==1,-1,1)/.56*.5*.98+np.where(r[f]==1,.5,0);U[f,1]=np.clip((y[f]-.48)/.88,0,1)*.49+.005
    a=r==2;Q=np.stack([ax,y,z],1)[a];d=(Q-SH)@D;q=(Q-SH)-d[:,None]*D;up=np.cross(v(0,0,1),D);t=np.abs(np.arctan2(q[:,2],q@up))/math.pi;U[a,0]=.01+t*.48;U[a,1]=.505+np.clip(d/.46,0,1)*.49
    l=r==3;cx=np.interp(-y[l],[-.85,-.468,-.09],[.072,.08,.085]);cz=np.interp(-y[l],[-.85,-.468,-.298,-.09],[0,.006,-.01,-.018]);t=np.abs(np.arctan2(z[l]-cz,ax[l]-cx))/math.pi;U[l,0]=.51+t*.48;U[l,1]=.505+np.clip((y[l]-.02)/.98,0,1)*.49
    return U
def pack(name,s,lo,hi,h,tris,kind,reach=.03,uv='cloth',extra=None):
    V,F,N=mesh(s,lo,hi,h,tris,ne=.0030 if kind=='hair' else 4e-4);A=ao(extra or s,V,N,reach);R=regions(V,F,N,kind)
    if uv=='cloth':
        key=(F.ravel()*4+np.repeat(R,3));u,inv=np.unique(key,return_inverse=True);vi=u//4;UV=uvs(V[vi],u%4);F=inv.reshape(-1,3);V,N,A=V[vi],N[vi],A[vi]
    elif uv=='face':
        x,y,z=V.T;UV=np.stack([.5+x/.27,(y-1.33)/.33],1);b=z<.0;UV[b,0]=np.where(x[b]>0,.995,.005);UV[b,1]=np.maximum(UV[b,1],.0)+ (1-np.maximum(UV[b,1],0))*np.clip(-z[b]/.02,0,1);UV=np.clip(UV,0,1)
    elif uv=='hair':q=V-v(0,1.505,-.012);UV=np.clip(np.stack([np.abs(np.arctan2(q[:,0],q[:,2]))/math.pi,.02+.96*(.5*np.clip((V[:,1]-.95)/.555,0,1)+.5*np.clip(np.arctan2(q[:,1],np.hypot(q[:,0],q[:,2]))/(math.pi/2),0,1))],1),0,1)
    else:UV=np.stack([.5+V[:,0]/.6,V[:,1]/1.75],1)
    W=weights(V,kind);o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w/=w.sum(1,keepdims=True);w8=np.round(w*255).astype(int);w8[:,0]+=255-w8.sum(1)
    # triangles in an order that is kind to the graphics chip is not needed at this size
    b=b''.join([np.round(V*8192).astype('<i2').tobytes(),np.round(np.clip(N,-1,1)*127).astype('i1').tobytes(),np.round(A*255).astype('u1').tobytes(),np.round(UV*65535).astype('<u2').tobytes(),o.astype('u1').tobytes(),w8.astype('u1').tobytes(),F.astype('<u2').tobytes()])
    assert len(V)<65536;R8=R.astype('u1').tobytes() if name=='skin' or kind=='bottom' else b''
    return dict(name=name,v=len(V),f=len(F)),b
def write(fn,parts):
    H=[];off=0;blob=b''
    for d,b in parts:
        b+=b'\0'*(-len(b)%4);d['o']=off;off+=len(b);blob+=b;H.append(d)
    j=json.dumps(H,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(fn,'wb').write(struct.pack('<I',len(j))+j+blob);return len(blob)
def eyes():   # the rim of the eye opening on the left, as points round the eye ball, for the lashes and lids
    c=EYE;R=ER;n=48;out=[]
    for i in range(n):
        a=i/n*2*math.pi;d=lambda f:v(math.sin(f)*math.cos(a),math.sin(f)*math.sin(a),math.cos(f));lo,hi=0.,1.5
        for f in np.linspace(.12,1.5,140):
            if SKIN((c+d(f)*R)[None])[0]<0:hi=f;break
            lo=f
        p=c+d(hi)*R;out.append([*p,*normal(SKIN,(p+d(hi)*.0012)[None])[0]])
    return np.array(out)
ER=.0265
z=np.linspace(.13,.05,400);q=np.stack([z*0+HX+.0,z*0+HY,z],1);zs=z[np.argmax(SKIN(q)<0)]
# the ball sits just behind the lids
rim=[]
for a in np.linspace(0,2*math.pi,16,endpoint=False):
    P=np.stack([HX+math.cos(a)*.0215+z*0,HY+math.sin(a)*.0165+z*0,z],1);rim.append(z[np.argmax(SKIN(P)<0)])
EYE=v(HX+.0012,HY,np.median(rim)-ER*.80)
if __name__=='__main__':
    LOD=dict(hi=1.) if os.environ.get('HI') else dict(hi=1.,lo=.34);only=sys.argv[1].split(',') if len(sys.argv)>1 and sys.argv[1]!='all' else None
    print('eye',EYE,zs,[round(r,4) for r in rim]);
    OUT='../../models/av/';os.makedirs(OUT,exist_ok=True);t0=time.time()
    B=((-.53,-.01,-.17),(.53,1.36,.17));TB=((-.53,.45,-.19),(.53,1.36,.17));BB=((-.25,.04,-.16),(.25,1.02,.17));HB=((-.26,1.06,-.32),(.26,1.76,.24));SB=((-.17,-.005,-.12),(.17,.26,.175));KB=((-.60,.45,-.27),(.60,1.42,.17))
    TR=dict(tee=5200,tank=4600,longt=6400,hoodie=8200,jacket=8200,shirt=7600,kurta=8600,shorts=4200,jeans=5600,joggers=5600,cargo=6200,skirt=6000)
    kinds=dict(shorts='bottom',jeans='bottom',joggers='bottom',cargo='bottom',skirt='skirt',kurta='kurta')
    jobs=[]
    jobs+=[('skin',lambda n,q:[pack('head',SKIN,(-.14,1.30,-.17),(.14,1.67,.15),.0021,15000*q,'body',.03,'face'),pack('skin',SKIN,(-.55,-.01,-.13),(.55,1.305,.15),.0040,15000*q,'body',.03,'plain')])]
    for k,f in GAR.items():jobs.append((k,lambda n,q,f=f:[pack(n,f(),*(BB if kinds.get(n)=='bottom' or n=='skirt' else TB),.0034,TR[n]*q,kinds.get(n,'body'),.035)]))
    for k,f in SHOE.items():jobs.append((k,lambda n,q,f=f:[pack(n+x,s,*SB,.0021,(6400 if i==0 else 1500)*q,'shoe',.025,'plain') for i,(x,s) in enumerate(zip(('','_2','_3'),f()))]))
    for k,f in HEAD.items():jobs.append((k,lambda n,q,f=f:[pack(n,f(),*HB,.0026,4200*q,'head',.03,'plain')]))
    for k,(f,l) in GLASS.items():jobs.append((k,lambda n,q,f=f,l=l:[pack(n,f(),(-.13,1.38,-.05),(.13,1.56,.15),.0015,3600*q,'head',.02,'plain'),pack(n+'_2',l(),(-.13,1.38,.05),(.13,1.56,.15),.0010,500*q,'head',.02,'plain')]))
    for k,f in BACK.items():jobs.append((k,lambda n,q,f=f:[pack(n,f(),*KB,.0036,7000*q,'back',.035,'plain')]))
    for k,f in HAIR.items():jobs.append((k+'_h',lambda n,q,f=f:[pack(n,f(),*HB,.0028,12000*q,'hair',.028,'hair')]))
    tot=0
    for n,f in jobs:
        if only and n not in only:continue
        for l,q in LOD.items():s=write(f'{OUT}{n}.{l}.bin',f(n,q));tot+=s
        print(n,s,round(time.time()-t0),flush=True)
    r=eyes();json.dump(dict(bones=BONES,parent=PAR,at=np.round(np.array(JP),4).tolist(),eye=np.round(EYE,4).tolist(),er=ER,rim=np.round(r,4).tolist()),open(OUT+'rig.json','w'),separators=(',',':'));print('total',tot)
