# Makes map/bd.json, the real roads of Bangladesh for Highway Rush. python3 build.py <folder with the two npm packages unpacked> <out.json>
# Roads and bazars: OpenStreetMap contributors (ODbL), through bangladesh-geojson. Streets of Dhaka: OpenStreetMap, through bd-offline-geocoder.
# Districts: HDX/OCHA COD-AB. Rivers: Natural Earth. Metres east and north of 90 E 23.7 N, transverse Mercator, scale 1.
import sys,json,math,collections
from pyproj import Transformer
from shapely.geometry import LineString,Point,Polygon,MultiPolygon
from shapely.strtree import STRtree
from shapely.ops import linemerge
import networkx as nx
SRC,OUT=sys.argv[1:3];P1=SRC+'/x_bangladesh-geojson-1.0.0/package/src/data/';P2=SRC+'/x_bd-offline-geocoder-0.1.1/package/data/';NE=SRC+'/../'
tm=Transformer.from_crs('EPSG:4326','+proj=tmerc +lat_0=23.7 +lon_0=90 +k=1 +ellps=WGS84 +units=m',always_xy=True).transform
prj=lambda l:[tm(a[0],a[1]) for a in l]
CL={'motorway':0,'trunk':1,'primary':2,'secondary':3,'tertiary':4,'residential':5,'living_street':5,'unclassified':5}
def lines(f):
    for q in json.load(open(f))['features']:
        p=q['properties'];g=q['geometry']
        for l in (g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]):
            if len(l)>1 and p['highway'] in CL:yield LineString(prj(l)),CL[p['highway']],p.get('name') or '',(p.get('ref') or '').replace(' ','').split(';')[-1],p.get('oneway')=='yes',any(k in (p.get('name') or '') for k in('Bridge','bridge','Setu','সেতু')) and not any(k in (p.get('name') or '') for k in('সড়ক','সড়ক'))
raw=[r for r in lines(P1+'bd-major-routes.geojson') if r[0].length>25]
# the Padma Bridge has no name in the package: it is the motorway between the two banks, 6.15 km
pa,pb=tm(90.262,23.4180)[1],tm(90.262,23.4733)[1];new=[]
for r in raw:
    c=list(r[0].coords)
    if r[1]!=0 or not(25500<r[0].centroid.x<28500) or max(p[1] for p in c)<pa or min(p[1] for p in c)>pb:new.append(r);continue
    if c[0][1]>c[-1][1]:c=c[::-1]
    g=LineString(c);S=[0]
    for y in(pa,pb):
        x=g.intersection(LineString([(0,y),(60000,y)]))
        if x.geom_type=='Point':S.append(g.project(x))
    S.append(g.length)
    for a,b in zip(S,S[1:]):
        if b-a<25:continue
        q=[g.interpolate(a)]+[Point(v) for v in c if a+1<g.project(Point(v))<b-1]+[g.interpolate(b)];l=LineString(q);on=pa<l.centroid.y<pb;new.append((l,0,'পদ্মা সেতু' if on else r[2],r[3] or 'N8',r[4],on))
raw=new
# two lines for the two directions become one road: keep the first, drop what runs beside it
raw.sort(key=lambda r:(r[4],-r[0].length));keep=[];dual=0
def near(l,pool,d):
    if not pool:return 0
    t=STRtree([k[0] for k in pool]);s=l.simplify(1);n=max(4,int(l.length/60));c=0
    for i in range(n+1):
        p=l.interpolate(i/n,normalized=True)
        if len(t.query(p,'dwithin',d)):c+=1
    return c/(n+1)
base=[r for r in raw if not r[4]];keep=[];tree=None
for i,r in enumerate(raw):
    if i%60==0 or i<200:tree=STRtree([k[0] for k in keep]) if keep else None;done=len(keep)
    l=r[0];n=max(5,int(l.length/50));pool=keep[done:];c=0;d=75 if r[4] else 32
    for j in range(n+1):
        p=l.interpolate(j/n,normalized=True)
        if (tree is not None and len(tree.query(p,'dwithin',d))) or any(k[0].distance(p)<d for k in pool):c+=1
    if c/(n+1)>.72:dual+=1;continue
    keep.append(r)
print('major',len(raw),'kept',len(keep),'dropped twins',dual,'km',round(sum(k[0].length for k in keep)/1000))
city=[r for r in lines(P2+'roads/dhaka_named_roads.geojson') if r[1]>2 and r[0].length>18]
maj=STRtree([k[0] for k in keep]);city=[r for r in city if sum(len(maj.query(r[0].interpolate(t,normalized=True),'dwithin',16))>0 for t in(.15,.5,.85))<2];print('city streets',len(city),'km',round(sum(k[0].length for k in city)/1000))
# knots: where an end meets another road, that road is cut there
def knit(R,tolE,tolX):
    L=[list(r[0].coords) for r in R];cuts=collections.defaultdict(list);geo=[r[0] for r in R];t=STRtree(geo)
    for i,r in enumerate(R):
        for e in (0,-1):
            p=Point(L[i][e]);best=None
            for j in t.query(p,'dwithin',tolE(r)):
                if j==i:continue
                d=geo[j].distance(p)
                if best is None or d<best[0]-1:best=(d,j)
            if best:
                g=geo[best[1]];s=g.project(p)
                s=0 if s<tolX(R[best[1]]) else g.length if s>g.length-tolX(R[best[1]]) else s
                q=g.interpolate(s)
                if 0<s<g.length:cuts[best[1]].append(s)
                L[i][e]=(q.x,q.y)
        # plain crossings of two roads on the ground
        for j in t.query(geo[i],'intersects'):
            if j<=i:continue
            x=geo[i].intersection(geo[j])
            for p in ([x] if x.geom_type=='Point' else [g for g in getattr(x,'geoms',[]) if g.geom_type=='Point']):
                if R[i][5] or R[j][5] or 0 in(R[i][1],R[j][1]):continue
                for k in(i,j):
                    s=geo[k].project(p)
                    if tolX(R[k])<s<geo[k].length-tolX(R[k]):cuts[k].append(s)
    out=[]
    for i,r in enumerate(R):
        g=geo[i];S=[0];
        for s in sorted(cuts[i]):
            if s-S[-1]>tolX(r)*.6 and g.length-s>tolX(r)*.6:S.append(s)
        S.append(g.length)
        for a,b in zip(S,S[1:]):
            pts=[g.interpolate(a)]+[Point(c) for c in g.coords if a+1<g.project(Point(c))<b-1]+[g.interpolate(b)];c=[(p.x,p.y) for p in pts]
            if a==0:c[0]=L[i][0]
            if b==g.length:c[-1]=L[i][-1]
            if len(c)>1 and LineString(c).length>4:out.append((LineString(c),*r[1:]))
    return out
allr=knit(keep+city,lambda r:130 if r[1]<3 else 26,lambda r:45 if r[1]<3 else 12)
# ends that lie close together are one knot
def weld(R,tol):
    P=[];
    for r in R:P+= [r[0].coords[0],r[0].coords[-1]]
    t=STRtree([Point(p) for p in P]);par=list(range(len(P)))
    def f(a):
        while par[a]!=a:par[a]=par[par[a]];a=par[a]
        return a
    for i,p in enumerate(P):
        big=R[i//2][1]<3
        for j in t.query(Point(p),'dwithin',tol[0] if big else tol[1]):
            if (R[j//2][1]<3)==big or Point(P[j]).distance(Point(p))<tol[1]:par[f(i)]=f(j)
    g=collections.defaultdict(list);[g[f(i)].append(P[i]) for i in range(len(P))];C={k:(sum(a[0] for a in v)/len(v),sum(a[1] for a in v)/len(v)) for k,v in g.items()};ids={k:n for n,k in enumerate(C)};nodes=[C[k] for k in C];E=[]
    for i,r in enumerate(R):
        a,b=f(2*i),f(2*i+1);c=[C[a]]+list(r[0].coords)[1:-1]+[C[b]]
        if a==b and LineString(c).length<150:continue
        E.append([ids[a],ids[b],c,*r[1:]])
    return nodes,E
nodes,E=weld(allr,(48,9))
def comps():
    G=nx.Graph();[G.add_edge(e[0],e[1]) for e in E];cc=sorted(nx.connected_components(G),key=len,reverse=True);return G,cc,{n:i for i,c in enumerate(cc) for n in c}
# where the twin of a road was dropped, or a name changes, a small gap can be left: close the shortest ones first
for limit in(120,250,450,800,1300,60):
    for _ in range(4):
        G,cc,of=comps();geo=[LineString(e[2]) for e in E];t=STRtree(geo);best={}
        for i,e in enumerate(E):
            if limit!=60 and e[3]>2:continue
            for n in e[:2]:
                if of[n]==of[max(cc[0],default=0)] and False:continue
                p=Point(nodes[n])
                if limit>450 and G.degree(n)>1:continue
                for j in t.query(p,'dwithin',limit):
                    if of[E[j][0]]==of[n] or (limit!=60 and E[j][3]>2):continue
                    d=geo[j].distance(p);k=of[n]
                    if k not in best or d<best[k][0]:best[k]=(d,n,j)
        if not best:break
        used=set();add=[]
        for d,n,j in sorted(best.values()):
            if j in used:continue
            used.add(j);e=E[j];g=geo[j];s=g.project(Point(nodes[n]))
            if s<25:m=e[0]
            elif s>g.length-25:m=e[1]
            else:
                q=g.interpolate(s);nodes.append((q.x,q.y));m=len(nodes)-1;c=list(g.coords);A=[p for p in c if g.project(Point(p))<s-1] or [c[0]];Z=[p for p in c if g.project(Point(p))>s+1] or [c[-1]];add.append([m,e[1],[nodes[m]]+Z,*e[3:]]);E[j]=[e[0],m,A+[nodes[m]],*e[3:]]
            if m!=n:add.append([n,m,[nodes[n],nodes[m]],min(5,max(2,e[3])) if limit!=60 else 5,e[4],e[5],False,False])
        E+=add
# a road that stops just before another one although the way round is long: the missing piece is put back
def cut(j,p):
    e=E[j];g=LineString(e[2]);s=g.project(p)
    if s<25:return e[0]
    if s>g.length-25:return e[1]
    q=g.interpolate(s);nodes.append((q.x,q.y));m=len(nodes)-1;c=list(g.coords);A=[v for v in c if g.project(Point(v))<s-1] or [c[0]];Z=[v for v in c if g.project(Point(v))>s+1] or [c[-1]];E.append([m,e[1],[nodes[m]]+Z,*e[3:]]);E[j]=[e[0],m,A+[nodes[m]],*e[3:]];return m
for limit in(200,500,1100,2200):
    done=0
    for _ in range(3):
        G=nx.Graph()
        for e in E:
            w=LineString(e[2]).length
            if not G.has_edge(e[0],e[1]) or G[e[0]][e[1]]['w']>w:G.add_edge(e[0],e[1],w=w)
        geo=[LineString(e[2]) for e in E];t=STRtree(geo);majd=collections.Counter(n for e in E if e[3]<3 for n in e[:2]);todo=[]
        for n,k in majd.items():
            if k!=1:continue
            p=Point(nodes[n]);D9=nx.single_source_dijkstra_path_length(G,n,cutoff=limit*4+2500,weight='w');b=None
            for j in t.query(p,'dwithin',limit):
                e=E[j]
                if e[3]>2 or n in e[:2] or e[0] in D9 or e[1] in D9:continue
                d=geo[j].distance(p)
                if b is None or d<b[0]:b=(d,n,j)
            if b:todo.append(b)
        used=set();c=0
        for d,n,j in sorted(todo):
            if j in used:continue
            used.add(j);m=cut(j,Point(nodes[n]))
            if m!=n:E.append([n,m,[nodes[n],nodes[m]],2,'','',False,False]);c+=1
        done+=c
        if not c:break
    print('gaps up to',limit,'m closed:',done)
G,cc,of=comps();main=set(cc[0]);lost=sum(LineString(e[2]).length for e in E if e[0] not in main)/1000;print('parts',len(cc),[len(c) for c in cc[:9]])
print('left out km',round(lost));par={}
def root(a):
    while par.get(a,a)!=a:a=par[a]
    return a
for e in E:
    if LineString(e[2]).length<(14 if e[3]<3 else 5):par[root(e[1])]=root(e[0])
for e in E:
    e[0],e[1]=root(e[0]),root(e[1]);e[2]=[nodes[e[0]]]+list(e[2][1:-1])+[nodes[e[1]]]
E=[e for e in E if (e[0]!=e[1] or LineString(e[2]).length>150) and LineString(e[2]).length>3];_,cc,of=comps();main=set(cc[0]);E=[e for e in E if e[0] in main]
# chains without a side road become one edge again
G=collections.defaultdict(list);[(G[e[0]].append(i),G[e[1]].append(i)) for i,e in enumerate(E)];dead=set()
for n in list(G):
    l=[i for i in G[n] if i not in dead]
    if len(l)!=2 or l[0]==l[1]:continue
    a,b=E[l[0]],E[l[1]]
    if (a[3],a[4],a[5],a[7])!=(b[3],b[4],b[5],b[7]):continue
    ca=a[2] if a[1]==n else a[2][::-1];sa=a[0] if a[1]==n else a[1];cb=b[2] if b[0]==n else b[2][::-1];eb=b[1] if b[0]==n else b[0]
    if sa==eb:continue
    E[l[0]]=[sa,eb,ca+cb[1:],*a[3:]];dead.add(l[1]);G[eb]=[l[0] if i==l[1] else i for i in G[eb]];G[n]=[]
E=[e for i,e in enumerate(E) if i not in dead];use=sorted({n for e in E for n in e[:2]});re={n:i for i,n in enumerate(use)}
names=[''];ni={'':0}
def nm(s):
    if s not in ni:ni[s]=len(names);names.append(s)
    return ni[s]
R0=lambda v:int(round(v));edges=[]
for a,b,c,k,name,ref,ow,br in E:
    if k>2:c=list(LineString(c).simplify(1.2).coords)
    q=[R0(v) for p in c for v in p];d=q[:2]+[q[i]-q[i-2] for i in range(2,len(q))];edges.append([re[a],re[b],k,nm(name),nm(ref),1 if br else 0,d])
D=[];ds={d['name']:d for d in json.load(open(P1+'bd-districts.json'))['districts']};al={'Chattogram':'Chittagong','Barishal':'Barisal','Cumilla':'Comilla','Bogura':'Bogra','Jashore':'Jessore','Brahamanbaria':'Brahmanbaria','Chapai Nawabganj':'Chapainawabganj','Chapai Nababganj':'Chapainawabganj',"Cox'S Bazar":"Cox's Bazar",'Coxs Bazar':"Cox's Bazar",'Netrakona':'Netrokona','Khagrachhari':'Khagrachari','Chapainababganj':'Chapainawabganj','Sirajganj':'Sirajgonj','Moulvibazar':'Maulvibazar','Nawabganj':'Chapainawabganj'};back={v:k for k,v in al.items()}
for q in json.load(open(P2+'boundaries/bgd_admin2.geojson'))['features']:
    n=q['properties']['adm2_name'];g=q['geometry'];pl=[Polygon(prj(p[0])) for p in (g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']])];pl.sort(key=lambda p:-p.area);pl=[p.simplify(450) for p in pl if p.area>6e6 or p is pl[0]]
    h=ds.get(n) or (ds.get('Nawabganj') if n.startswith('Chapai') else None) or ds.get(al.get(n,'')) or ds.get(back.get(n,''))
    if not h:print('no seat for',n);c=pl[0].representative_point();hx,hy,bn=c.x,c.y,''
    else:(hx,hy),bn=tm(float(h['long']),float(h['lat'])),h['bn_name']
    D.append({'n':n,'b':bn,'v':q['properties']['adm1_name'],'at':[R0(hx),R0(hy)],'p':[[R0(v) for c in p.exterior.coords[:-1] for v in c] for p in pl]})
et=STRtree([LineString(e[2]) for e in E]);B=[]
for q in json.load(open(P1+'bd-bazars.geojson'))['features']:
    n=q['properties']['name'];x,y=tm(*q['geometry']['coordinates'][:2])
    if n and len(et.query(Point(x,y),'dwithin',650)):B.append([R0(x),R0(y),n])
box=(87.9,20.4,92.8,26.8);W=[]
for q in json.load(open(NE+'ne_10m_rivers_lake_centerlines.json'))['features']:
    g=q['geometry']
    for l in ((g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]) if g else []):
        run=[]
        for a in l+[[0,0]]:
            if box[0]<a[0]<box[2] and box[1]<a[1]<box[3]:run.append(a)
            else:
                if len(run)>1:W.append([nm(q['properties'].get('name') or ''),[R0(v) for p in prj(run) for v in p]])
                run=[]
json.dump({'v':1,'names':names,'nodes':[R0(v) for n in use for v in nodes[n]],'edges':edges,'districts':D,'bazars':B,'rivers':W},open(OUT,'w'),ensure_ascii=False,separators=(',',':'))
import os;print('nodes',len(use),'edges',len(edges),'km',round(sum(LineString(e[2]).length for e in E)/1000),'bridges',sum(e[5] for e in edges),'districts',len(D),'bazars',len(B),'bytes',os.path.getsize(OUT))
