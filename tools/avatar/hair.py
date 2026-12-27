from body import *
import random
A=v(.1165,.1185,.1325)
def P(az,el,r=1.0,dy=0):   # a point over the scalp: az 0 is the front, + is the left side, el 90 is the top
    a,e=math.radians(az),math.radians(el);return HC+v(0,.012,0)+A*v(math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e))*r+v(0,dy,0)
FACE=ell(v(0,1.43,.105),(.088,.106,.080))
def base(t=.006,low=1.425,front=.036):
    b=ell(HC+v(0,.012,0),A+t).u(ell(v(0,1.455,-.045),(.088+t,.09,.085)),.04)
    b=b.cut(ell(v(0,1.452,.105),(.0985,.082+front*.6,.085)),.012).cut(mir(lambda s:ell(v(s*.128,1.452,.012),(.04,.043,.038))),.012)
    return b.both(plane(v(0,low,-.02),v(0,-1,.35)),.012)
def R(seed):return random.Random(seed)
def side():
    r=R(3);l=[]
    for i in range(13):                                          # from the parting on the left, up and over to the right
        t=i/12;q=lambda a,b:a+(b-a)*t;l.append(lock([P(q(36,96),q(47,80),.97),P(q(20,24),q(48,86),q(1.27,1.17)),P(q(-30,-100),q(37,56),q(1.29,1.19)),P(q(-68,-130),q(12,6),q(1.20,1.08)),P(q(-84,-138),q(-10,-22)+r.uniform(-3,3),q(1.11,1.01))],[.008,.021,.026,.017,.001],13,.004,.46))
    for i in range(6):                                           # loose ends that lift off the sweep
        l.append(lock([P(26-i*5,52+i*5,1.12),P(-4-i*9,50+i*3,1.30-.012*i),P(-48-i*9,28-i*2,1.29),P(-72-i*9,8-i*3+r.uniform(-3,3),1.27)],[.005,.012,.011,.0008],11,.002,.5))
    for i in range(7):                                           # the short side
        t=i/6;l.append(lock([P(40+t*28,50+t*26,.98),P(52+t*34,42,1.18),P(67+t*42,14,1.13),P(76+t*46,-12-t*8+r.uniform(-3,3),1.04)],[.008,.018,.016,.001],10,.004,.46))
    for i in range(15):                                          # the back, short and lying down
        az=112+i*9.9;l.append(lock([P(az,76,.98),P(az-6,38,1.14),P(az-10,4,1.08),P(az-12,-24+r.uniform(-4,4),1.0)],[.012,.021,.018,.002],9,.004,.46))
    return base(.0040,1.425,.13).u(un(l,.003),.005)
def crew():return base(.0045,1.43).noise(.0007,900.)
def fringe():
    r=R(5);l=[]
    for i in range(17):
        az=-78+i*9.6;l.append(lock([P(az*.5+16,86,1.04),P(az*.8+6,50,1.22+r.uniform(-.02,.03)),P(az-10,13+abs(az)*-.09+r.uniform(-4,4),1.15)],[.012,.023,.004],8,.004,.55))
    for i in range(18):
        az=88+i*10.8;l.append(lock([P(az,82,1.04),P(az+4,45,1.15+r.uniform(-.02,.02)),P(az+6,r.uniform(-24,-14),1.03)],[.012,.022,.005],7,.004,.55))
    return base(.0055).u(un(l,.004),.009)
def spiky():
    r=R(8);l=[]
    for ring,(el,n,le) in enumerate(((84,5,.36),(62,11,.36),(40,15,.28),(19,15,.17))):
        for i in range(n):
            az=i*360/n+ring*13+r.uniform(-6,6)
            if ring==3 and -62<((az+180)%360)-180<62:continue
            fr=math.cos(math.radians(az));e2=el+(16 if fr>0 else -4)+r.uniform(-6,6);l.append(lock([P(az,el,1.0),P(az+5,el+(e2-el)*.6,1.12+le*.35),P(az+12,min(89,e2),1.10+le+r.uniform(-.05,.05))],[.021,.017,.0025],7,.003,.75))
    return base(.005).u(un(l,.003),.007)
def mohawk():
    r=R(2);l=[]
    for i in range(12):
        t=i/11;c=16+t*118
        for s in(-1,0,1):
            el=c+r.uniform(-3,3);az=0 if el<=90 else 180;e=el if el<=90 else 180-el;h=.40-.30*abs(t-.32);p=P(az,e,1.0)+v(s*.026,0,0);q=P(az,e,1.0+h*.6)+v(s*.030+r.uniform(-.006,.006),.004,-.008);z=P(az,e,1.0+h)+v(s*.024+r.uniform(-.01,.01),.012,-.034);l.append(lock([p,q,z],[.020,.018,.004],7,.004,.8))
    return base(.0025).noise(.0005,1000.).u(un(l,.004),.006)
def curly():
    r=R(9);l=[]
    for i in range(150):
        y=1-(i+.5)/150*1.28;a=i*2.39996;el=math.degrees(math.asin(y));az=math.degrees(a)%360;az=az-360 if az>180 else az
        if el<20 and abs(az)<66:continue
        if el<4 and abs(az)<100:continue
        l.append(ell(P(az,el,1.10+r.uniform(-.03,.06)),(r.uniform(.017,.023),)*3))
    return base(.012).u(un(l,.005),.010)
def bangs(l,r,lo=9,n=12,w=60):   # a full fringe of broad flat locks that part a little at the tips
    for i in range(n):
        az=-w+i*2*w/(n-1);e=lo+r.uniform(-1.2,1.2)+abs(az)*-.10;l.append(lock([P(az*.30,87,1.06),P(az*.72,58,1.22),P(az*.95,32,1.20),P(az+r.uniform(-1.2,1.2),e,1.125)],[.011,.022,.0225,.0125],11,.0022,.36))
def curtain(l,r,y1,az0=62,n=23,inward=0,wave=0,out=.02):
    for i in range(n):
        az=az0+i*(360-2*az0)/(n-1);a=P(az,82,1.08);m=P(az,28,1.13);k=v(math.sin(math.radians(az)),0,math.cos(math.radians(az)));L0=v(m[0],1.40,m[2])+k*.004;y=y1+r.uniform(-.012,.012);pts=[a,P(az,58,1.165),m,L0]
        n2=6
        for j in range(1,n2+1):
            t=j/n2;pts.append(v(L0[0],1.40+(y-1.40)*t,L0[2])+k*(out*t-inward*t*t+wave*math.sin(t*9+i*.35))+v(0,0,-.012*t if math.cos(math.radians(az))<.3 else 0))
        l.append(tube(pts,[.012,.019,.021,.021]+[.021-.003*j/n2*2 if j<n2 else .007 for j in range(1,n2+1)],22,.006,.5,up=k))
def longs():
    r=R(1);l=[];bangs(l,r);curtain(l,r,1.13);return base(.0055).u(un(l,.004),.009)
def bob():
    r=R(4);l=[];bangs(l,r,11);curtain(l,r,1.325,58,23,.040,0,.030);return base(.0055).u(un(l,.004),.009)
def wavy():
    r=R(6);l=[]
    for i in range(9):
        t=i/8;l.append(lock([P(24,66+t*20,1.04),P(-14-t*30,62+t*10,1.24),P(-58-t*14,26,1.17)],[.012,.021,.012],8,.004,.55))
    for i in range(5):l.append(lock([P(28+i*4,64+i*5,1.04),P(48+i*6,48,1.17),P(66+i*4,20,1.13)],[.012,.018,.011],8,.004,.55))
    curtain(l,r,1.16,64,21,0,.0085,.026);return base(.0055).u(un(l,.004),.009)
def slick(l,to,n=26):
    for i in range(n):
        az=-150+i*300/(n-1);s=P(az*.62,26+18*math.cos(math.radians(az*.62)),1.02) if abs(az)<110 else P(az,-4,1.02);l.append(lock([s,(s+to)/2+(s-HC)*.25+(to-HC)*.18,to],[.008,.016,.014],8,.004,.6))
def pony():
    r=R(7);l=[];to=P(180,38,1.12);slick(l,to);t=[]
    for i in range(11):
        a=i*2.4;q=.013*math.sqrt(i/11);o=v(math.cos(a)*q,math.sin(a)*q,0);t.append(tube([to+o,to+o*1.6+v(0,.035,-.050),to+o*2.3+v(0,-.03,-.098),to+o*2.4+v(0,-.13,-.096),to+o*1.6+v(r.uniform(-.01,.01),-.235-r.uniform(0,.03),-.066)],[.010,.017,.019,.016,.003],14,.003,.8))
    for s in(-1,1):l.append(lock([P(s*22,52,1.04),P(s*48,36,1.17),P(s*70,4,1.10),P(s*72,-22,1.10)],[.007,.011,.010,.003],9,.003,.6))
    return base(.0055).u(un(l,.004),.009).u(un(t,.004),.004).u(tor(to+v(0,.012,-.014),rot(-.95,0,0),.017,.0085),.002)
def twins():
    r=R(12);l=[];bangs(l,r,10,13,56);al=[]
    for s in(-1,1):
        to=P(s*112,34,1.12)
        for i in range(12):
            az=s*(8+i*15);l.append(lock([P(az,74 if i<6 else 40-i*3,1.03),(P(az,60,1.12)+to)/2+(to-HC)*.06,to],[.010,.017,.013],7,.004,.6))
        for i in range(9):
            a=i*2.4;q=.013*math.sqrt(i/9);o=v(0,math.sin(a)*q,math.cos(a)*q);al.append(tube([to+o,to+o*1.7+v(s*.042,.022,-.006),to+o*2.4+v(s*.078,-.05,-.008),to+o*2.4+v(s*.074,-.15,0),to+o*1.4+v(s*.050,-.265-r.uniform(0,.02),.012)],[.010,.017,.020,.017,.003],14,.003,.8))
    return base(.0055).u(un(l,.004),.009).u(un(al,.004),.004)
def bun():
    r=R(10);l=[];to=P(180,58,1.16);slick(l,to);b=[]
    for i in range(9):
        a=i*.7;b.append(tor(to+v(0,.034,-.022),rot(-.55+math.sin(a)*.5,a,0),.026,.0155))
    for s in(-1,1):l.append(lock([P(s*16,54,1.04),P(s*44,34,1.17),P(s*68,0,1.09),P(s*66,-32,1.13)],[.007,.011,.010,.003],9,.003,.6))
    return base(.0055).u(un(l,.004),.009).u(un(b,.004),.006)
G=lambda f,a=.0005,n=58:(lambda:f().pleat(a,n,1.80,.10))
HAIR=dict(side=side,crew=crew,fringe=G(fringe),spiky=spiky,mohawk=mohawk,curly=curly,long=G(longs),bob=G(bob),wavy=G(wavy),pony=G(pony,0.0005,70),twins=G(twins,0.0005,70),bun=G(bun,0.0005,70))
