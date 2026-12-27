from body import *
from hair import base as hbase
def arms(t,a=.0,b=.44,ex=0,cuff=0):   # sleeves: t looseness at the shoulder, ex extra at the end; from a to b along the arm
    def f(s):
        m=v(s,1,1);p=lambda q:np.array(q)*m;q=lambda d:SH+D*d+(v(0,0,.012)*max(0,(d-.232)/.2));ds=[0,.07,.15,.232,.30,.37,.432];rs=[.040,.0365,.032,.0275,.029,.025,.0185]
        pts=[d for d in ds if d<b-.01]+[b];R=[np.interp(d,ds,rs)+t+(ex*(max(0,(d-.03)/(b-.03)))) for d in pts]
        l=tube([p(q(d)) for d in pts]+[p(q(b+.05))],R+[R[-1]],22);l=l.both(plane(p(q(b)),D*m),.003)
        if cuff:l=l.u(tube([p(q(b-.028)),p(q(b-.012)),p(q(b+.002))],[.0185+cuff,.0195+cuff,.0175+cuff],6),.006)
        return l
    return f
slab=lambda f,y0,y1,k=.002:f.both(box(v(0,(y0+y1)/2,0),(.6,(y1-y0)/2,.6)),k)
def top(t=.012,sl=.15,slt=.012,ex=.010,hem=.850,flare=.003,neck=.0475,cuff=0,drop=0,fold=.0012,band=0,nk=1.294):
    b=torso().off(t).u(ell(v(0,1.0,.002),(.112+t,.16,.080+t)),.05).u(tube([v(0,1.06,0),v(0,.95,0),v(0,.86,0),v(0,hem-.05,0)],[.110+t,.130+t+flare*.4,.143+t+flare*.8,.146+t+flare],12,.002,.72,(0,0,1)),.03)
    b=b.cut(plane(v(0,hem,0),v(0,-1,0)).off(0) if False else box(v(0,hem-.25,0),(.5,.25,.5)),.004)
    if sl:
        A=arms(slt,0,sl,ex,cuff);b=b.u(mir(A),.022)
    b=b.fold(fold,(9,33,26),(31,12,9))
    if band:b=b.u(slab(tube([v(0,hem-.02,0),v(0,hem+.06,0)],[.144+t+band+flare]*2,6,.002,.72,(0,0,1)),hem,hem+.032,.004),.004)
    n=cone(v(0,1.306-drop,.010),v(0,1.44,-.035),neck,neck+.03);return b.cut(n,.006).cut(cone(v(0,1.22,-.014),v(0,1.44,-.034),neck+.0125,neck+.0125).cut(plane(v(0,nk-drop,-.02),v(0,1,.46))),.003)
def ring(r,t,y=1.296,z=-.012,tilt=.42):return tor(v(0,y,z),rot(tilt,0,0),r,t)
def tee():return top().u(ring(.0598,.0050,1.294,-.020,.43),.003)
def tank():return top(.010,0,neck=.060,drop=.012,hem=.845).cut(mir(lambda s:cone(v(s*.150,1.20,-.012),v(s*.20,1.23,-.012),.050,.06)),.008).u(ring(.0722,.0044,1.282,-.020,.43),.004)
def longt():return top(.013,.425,.012,.004,.852,.004,cuff=.0105,fold=.0014,band=.004).u(ring(.0598,.0062,1.294,-.020,.43),.004)
def hoodie():
    h=top(.020,.425,.019,.006,.850,.002,neck=.050,cuff=.015,fold=.0020,band=.006,nk=1.300)
    hood=tor(v(0,1.292,-.036),rot(.62,0,0),.072,.021).u(ell(v(0,1.225,-.116),(.074,.072,.026),rot(.15,0,0)),.03)
    pk=box(v(0,.935,.094),(.078,.050,.006),.012,rot(.05,0,0)).cut(mir(lambda s:cone(v(s*.092,.96,.096),v(s*.070,.995,.096),.024,.02)),.004)
    return h.u(hood,.012).u(pk,.004)
def jacket():
    h=top(.021,.425,.022,.004,.880,.001,neck=.053,cuff=.015,fold=.0016,band=.007,nk=1.304)
    return h.u(ring(.0650,.0125,1.303,-.020),.006).cut(cone(v(0,1.33,.085),v(0,.86,.125),.0024,.0024),.002).u(mir(lambda s:box(v(s*.075,.955,.099),(.026,.0025,.0035),.002,rot(0,0,s*1.0))),.002)
def shirt(sl=.19,hem=.832):
    h=top(.013,sl,.014,.010,hem,.004,neck=.050,fold=.0010,nk=1.302)
    col=mir(lambda s:un([cone(v(s*.012,1.268,.050),v(s*.060,1.290,.028),.0085,.011,.5,(0,.5,1)),cone(v(s*.060,1.290,.028),v(s*.063,1.314,-.03),.011,.012,.5,(s,.3,0)),cone(v(s*.063,1.314,-.03),v(0,1.316,-.07),.012,.012,.5,(0,.3,-1)),cone(v(s*.014,1.268,.052),v(s*.042,1.232,.074),.010,.0035,.5,(0,.4,1))],.008))
    h=h.u(col,.003).u(cone(v(0,1.262,.052),v(0,1.2,.086),.0062,.0062,.4),.003).u(cone(v(0,1.2,.086),v(0,hem+.012,.106),.0062,.0062,.4),.003)
    return h.u(un([ell(v(0,1.235-i*.072,(.083 if i<1 else .098)+(i>1)*.007),(.0052,.0052,.004)) for i in range(6)]),.001)
def kurta():
    h=top(.015,.41,.015,.006,.80,.0,neck=.049,fold=.0009,nk=1.300);sk=tube([v(0,.95,0),v(0,.84,0),v(0,.70,0),v(0,.56,0)],[.150,.168,.174,.180],12,.002,.72).fold(.0030,(60,4,30),(20,9,0)).cut(box(v(0,.28,0),(.5,.28,.5)),.003).cut(mir(lambda s:box(v(s*.185,.6,0),(.034,.13,.0035),.001)),.002)
    h=h.u(sk,.02).u(ring(.0608,.0100,1.303,-.020),.004).u(cone(v(0,1.268,.052),v(0,1.2,.089),.0095,.0095,.35),.003).u(cone(v(0,1.2,.089),v(0,1.1,.100),.0095,.0095,.35),.003)
    return h.u(un([ell(v(0,1.243-i*.045,.079+i*.0085),(.0055,.0055,.004)) for i in range(4)]),.001)
def leg(t0,t1,y0,ex=0):  # trouser leg: looseness at the hip and at the end, y of the end
    def f(s):
        m=v(s,1,1);Y=[.85,.72,.538,.468,.378,.298,.148,.09];X=[.072,.075,.079,.08,.082,.083,.084,.085];Z=[0,.004,.010,.006,-.004,-.010,-.018,-.018];R=[.078,.066,.0495,.043,.0435,.044,.0295,.029]
        ys=[y for y in Y if y>y0+.01]+[y0,y0-.05];c=lambda y,A:np.interp(-y,[-q for q in Y],A);pts=[v(c(y,X)*s,y,c(y,Z)) for y in ys];rr=[max(c(y,R),.034 if y<.42 else 0)+t0+(t1-t0)*min(1,(.85-y)/(.85-y0)) for y in ys];rr[-1]=rr[-2]
        return tube(pts,rr,24).both(plane(v(0,y0,0),v(0,-1,0)),.003)
    return f
def bottom(t0=.010,t1=.012,y0=.09,fold=.0014,waist=.985):
    h=torso().off(.010).both(box(v(0,(waist+.80)/2,0),(.3,(waist-.80)/2,.3)),.004).u(mir(leg(t0,t1,y0)),.022).cut(box(v(0,.55,0),(.0012,.245,.2)),.006)
    h=h.fold(fold,(17,44,30),(23,13,8));return h.u(tor(v(0,waist-.012,.001),np.eye(3),.1,.012,sc=(1.06,1.2,.74)),.003)
def shorts():return bottom(.012,.026,.50,.0018).u(ell(v(0,.972,.082),(.008,.008,.004)),.001)
def jeans():
    h=bottom(.008,.012,.085,.0018);return h.u(mir(lambda s:leg(.009,.0165,.085)(s).both(box(v(0,.105,0),(.3,.021,.3)),.002)),.002).u(mir(lambda s:box(v(s*.058,.865,-.108),(.032,.035,.003),.004,rot(-.12,0,0))),.002).u(ell(v(0,.972,.084),(.008,.008,.004)),.001)
def joggers():
    h=bottom(.014,.022,.125,.0021);return h.u(mir(lambda s:tube([v(s*.084,.15,-.018),v(s*.085,.115,-.018),v(s*.085,.088,-.018)],[.043,.0405,.0385],8)),.008).u(mir(lambda s:cone(v(s*.012,.965,.086),v(s*.017,.90,.108),.0025,.0025)),.001)
def cargo():
    h=bottom(.014,.026,.10,.0021);pk=mir(lambda s:box(v(s*.152,.60,.0),(.014,.052,.040),.008).u(box(v(s*.157,.648,.0),(.0125,.014,.043),.006),.002).u(box(v(s*.150,.33,-.005),(.012,.040,.034),.008),.0));return h.u(pk,.005)
def skirt():
    h=torso().off(.011).both(box(v(0,.94,0),(.3,.05,.3)),.004).u(tube([v(0,.95,0),v(0,.88,-.002),v(0,.78,-.002),v(0,.66,-.002)],[.116,.142,.172,.202],12,.002,.80).pleat(.0068,20,.93,.12).both(plane(v(0,.665,0),v(0,-1,0)),.002),.008);return h.u(tor(v(0,.978,.001),np.eye(3),.1,.012,sc=(1.06,1.2,.74)),.003).cut(ell(v(0,.62,0),(.175,.16,.135)),.002)
def shoe(h=.10,toe=1.,sole=.016,cuff=.042,chunky=0):
    def f(s):
        x=.088*s;c=lambda dx,y,z:v(x+dx*s,y,z);b=un([cone(c(0,.058,-.045),c(.002,.045,.055),.034,.034),cone(c(.002,.045,.055),c(.003,.041,.110),.0375*toe,.0355*toe)],.02).u(cone(c(0,.05,-.045),c(0,h+.03,-.020),.036,cuff-.002),.022).both(box(c(0,h/2,0),(.2,h/2,.3)),.005)
        b=b.cut(cone(c(0,h-.018,-.020),c(0,h+.05,-.020),cuff-.010,cuff-.006),.004).both(plane(c(0,.012,0),v(0,-1,0)),.002);so=un([cone(c(0,.014,-.048),c(.002,.014,.045),.0385+chunky,.040+chunky,.34+chunky*8,(0,1,0)),cone(c(.002,.014,.045),c(.003,.0145,.112),.042+chunky,.0375+chunky,.34+chunky*8,(0,1,0))],.006).both(plane(c(0,.001,0),v(0,-1,0)),.002).both(plane(c(0,sole*2,0),v(0,1,0)),.003);return b,so
    return f
def both2(f,extra=None):
    a=[f(1),f(-1)];u=a[0][0].u(a[1][0]);
    if extra:u=u.u(mir(extra),.003)
    return u,a[0][1].u(a[1][1])
lace=lambda n,y0,dy,z0,dz,w=.014:(lambda s:un([cone(v(s*.0895-w,y0+i*dy,z0+i*dz),v(s*.0895+w,y0+i*dy,z0+i*dz),.0032,.0032) for i in range(n)]))
def sneaker():return both2(shoe(.092),lace(3,.070,.0075,.072,-.017))
def hightop():return both2(shoe(.150,1.04,.018,.043,.002),lace(6,.070,.0125,.072,-.0125))
def boot():return both2(shoe(.205,1.10,.020,.046,.005),lace(6,.076,.0150,.068,-.0100,.015))
def slide():
    a,b=both2(shoe(.05));st=mir(lambda s:tor(v(s*.09,.030,.050),rot(0,0,math.pi/2)@np.eye(3),.045,.0065,sc=(1,2.6,1)).both(plane(v(0,.018,0),v(0,-1,0)),.002));f=mir(lambda s:cone(v(s*.088,.045,-.045),v(s*.091,.036,.105),.029,.026).u(cone(v(s*.088,.05,-.04),v(s*.087,.20,-.018),.034,.036),.02));return st,b,f
# ---- on the head
HEADC=v(0,1.540,-.014)
def cap():
    d=ell(HEADC,(.127,.122,.139)).both(plane(v(0,1.548,0),v(0,-1,.10)),.004);br=ell(v(0,1.560,.108),(.090,.030,.100)).cut(ell(v(0,1.536,.104),(.110,.036,.12)),.002).both(plane(v(0,1.55,.075),v(0,-.1,-1)),.003).both(plane(v(0,1.52,.0),v(0,-1,0)))
    return d.pleat(.0009,6,1.72,.05).u(br,.005).u(ell(v(0,1.661,-.016),(.009,.006,.009)),.002)
def beanie():
    d=ell(HEADC+v(0,.004,-.006),(.127,.132,.140)).both(plane(v(0,1.553,0),v(0,-1,.12)),.004);return d.u(ell(HEADC+v(0,.004,-.006),(.133,.140,.146)).both(plane(v(0,1.553,0),v(0,-1,.12)),.006).both(plane(v(0,1.590,0),v(0,1,-.12)),.006),.002).pleat(.0015,46,1.67,.06)
def bucket():
    d=ell(HEADC+v(0,.004,0),(.130,.126,.140)).both(plane(v(0,1.655,0),v(0,1,0)),.010).both(plane(v(0,1.555,0),v(0,-1,.05)),.003);C=lambda y,o:prim(1,v(0,y,-.012),frame((0,-1,0)),[.12,.118+o,.226+o],sc=(1,1,1.05));br=C(1.60,.004).cut(C(1.60,-.0035),.001).both(box(v(0,1.546,0),(.3,.022,.3)),.003);return d.u(br,.004)
def phones():
    return tube([v(math.sin(a)*.139,1.482+math.cos(a)*.180,-.012) for a in np.linspace(-1.50,1.50,11)],[.009]*2+[.0115]*7+[.009]*2,26).u(mir(lambda s:cone(v(s*.121,1.470,-.012),v(s*.150,1.470,-.012),.042,.038).both(plane(v(s*.152,1.47,0),v(s,0,0)),.006)),.006)
def crown():
    b=tube([v(0,1.60,-.014),v(0,1.63,-.014)],[.112,.115],4,.002,1.05).both(box(v(0,1.625,0),(.2,.026,.2)),.002);sp=un([cone(v(math.sin(a)*.112,1.632,-.014+math.cos(a)*.119),v(math.sin(a)*.124,1.690,-.014+math.cos(a)*.131),.019,.004,.4,(math.sin(a),0,math.cos(a))).u(ell(v(math.sin(a)*.125,1.693,-.014+math.cos(a)*.132),(.0072,)*3)) for a in np.arange(7)*2*math.pi/7]);return b.u(sp,.004).cut(ell(v(0,1.62,-.014),(.105,.3,.111)),.002)
def cat():
    return tube([v(math.sin(a)*.128,1.500+math.cos(a)*.158,-.004) for a in np.linspace(-1.35,1.35,9)],[.005]*9,20).u(mir(lambda s:cone(v(s*.070,1.625,-.004),v(s*.092,1.700,-.004),.031,.005,.45).cut(cone(v(s*.071,1.632,.012),v(s*.089,1.680,.010),.018,.004,.5),.003)),.005)
def glass(kind):
    def f():
        Z=.1165;fr=[]
        for s in(-1,1):
            R=rot(0,s*.20,0);c=v(s*.0455,1.4780,Z-.004)
            if kind=='round':fr.append(tor(c,R@rot(math.pi/2,0,0),.0325,.0030))
            else:
                h=(.0345,.0265) if kind=='square' else (.037,.0245);fr.append(box(c,(h[0]+.0035,h[1]+.0035,.03),.014,R).cut(box(c,(h[0]-.0012,h[1]-.0012,.04),.011,R)).both(box(c,(.06,.06,.0032),0,R),.0012))
            fr.append(cone(v(s*.0800,1.4880,Z-.017),v(s*.1125,1.489,.02),.0027,.0025));fr.append(cone(v(s*.1125,1.489,.02),v(s*.1160,1.484,-.03),.0025,.0025))
        return un(fr+[cone(v(-.0135,1.4850,Z+.0005),v(.0135,1.4850,Z+.0005),.0028,.0028)],.002)
    return f
def lens(kind):
    def f():
        l=[]
        for s in(-1,1):
            R=rot(0,s*.20,0);c=v(s*.0455,1.4780,.1125)
            l.append(cone(c-R@v(0,0,.0012),c+R@v(0,0,.0012),.0315,.0315).both(box(c,(.05,.05,.0014),0,R)) if kind=='round' else box(c,(.0345,.0265,.02),.012,R).both(box(c,(.05,.05,.0012),0,R)) if kind=='square' else box(c,(.037,.0245,.02),.012,R).both(box(c,(.05,.05,.0012),0,R)))
        return l[0].u(l[1])
    return f
# ---- on the back
def wings():
    l=[]
    for s in(-1,1):
        root=v(s*.030,1.165,-.112);top=[root,v(s*.13,1.29,-.150),v(s*.27,1.385,-.170),v(s*.375,1.34,-.178)];l.append(tube(top,[.014,.017,.015,.008],14,.003,.6))
        for ring,(n,L0,w) in enumerate(((11,.33,.021),(9,.21,.019),(8,.12,.016))):
            for i in range(n):
                t=(i+.4)/n;q=np.array(bez([top[0],top[1]*1.0,top[2],top[3]],21)[int(t*20)]);an=math.radians(-96+t*62);Ln=L0*(.55+.62*t if ring==0 else .7+.4*t);d=v(s*math.cos(an),math.sin(an),-.05);e=q+d*Ln+v(0,0,-.004*ring*0);c=q+d*Ln*.5+v(s*.012,.0,0)
                l.append(tube([q+v(0,0,.006*ring),c+v(0,0,.007*ring),e+v(0,0,.006*ring)],[w*.7,w,w*.35],8,.001,.26,(0,0,1)))
    return un(l,.0015)
def pack():
    b=box(v(0,1.10,-.165),(.105,.135,.052),.040).u(box(v(0,1.05,-.222),(.076,.062,.020),.018),.004).u(cone(v(-.03,1.245,-.160),v(.03,1.245,-.160),.007,.007),.004);st=mir(lambda s:tube([v(s*.062,1.225,-.115),v(s*.074,1.294,-.045),v(s*.080,1.262,.045),v(s*.088,1.16,.103),v(s*.108,1.03,.075),v(s*.118,.985,-.03),v(s*.085,.985,-.13)],[.0125]*7,22,.002,.42));return b.u(st,.004)
def cape():
    l=tube([v(0,1.288,-.088),v(0,1.16,-.128),v(0,.92,-.150),v(0,.60,-.175),v(0,.50,-.180)],[.066,.128,.165,.200,.205],18,.002,.16).fold(.006,(70,3,0),(12,8,0)).both(box(v(0,.9,0),(.4,.39,.4)),.003);return l.u(ring(.066,.008,1.294,-.014),.006)
GAR=dict(tee=tee,tank=tank,longt=longt,hoodie=hoodie,jacket=jacket,shirt=shirt,kurta=kurta,shorts=shorts,jeans=jeans,joggers=joggers,cargo=cargo,skirt=skirt)
SHOE=dict(sneaker=sneaker,hightop=hightop,boot=boot,slide=slide)
HEAD=dict(cap=cap,beanie=beanie,bucket=bucket,phones=phones,crown=crown,cat=cat);GLASS=dict(round=(glass('round'),lens('round')),square=(glass('square'),lens('square')),shades=(glass('shades'),lens('shades')))
BACK=dict(wings=wings,pack=pack,cape=cape)
