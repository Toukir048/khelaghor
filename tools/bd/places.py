# real places for the roads of Highway Rush: step 1 of 2. python3 places.py <base.json of dhaka_escape> <Bangladesh-Geo/api-server/data> <out.json>
# Dhaka: OpenStreetMap contributors (ODbL). Stations, terminals, sights, universities, markets: Bangladesh Geo by Sharif Uddin Jumman (CC BY 4.0)
import json,sys,gzip,math,re
from pyproj import Transformer
tm=Transformer.from_crs('EPSG:4326','+proj=tmerc +lat_0=23.7 +lon_0=90 +k=1 +ellps=WGS84 +units=m',always_xy=True).transform
B,G,OUT=sys.argv[1:4];j=json.load(open(B));K=j['scale'];LA,LO=23.75,90.398;KX=math.cos(math.radians(LA))*111320;KZ=110540
out=[];seen=set()
GEN=re.compile(r'^(shop|store|tailor shop|water.?point|drinking water.*|restaurant|pharmacy|tea stall|bakery shop|butcher|grocery( shop)?|market|mosque|school|atm|hotel|unknown|\?+)$',re.I)
def add(lat,lon,k,n,full=True):
    n=re.sub(r'\s+',' ',(n or '').strip());n=re.split(r', ?(Gas station|Dhaka)\b',n)[0].strip(' ,.-(')
    if len(n)>=39 and ' ' in n and not full:n=n.rsplit(' ',1)[0].strip(' ,.-(&')
    if k!='p' and (len(n)<3 or GEN.match(n) or re.match(r'(dr|md|মোঃ|ডাঃ|ডা)[\. ]',n,re.I) or not re.search(r'[A-Za-z\u0980-\u09ff]{2}',n) or re.search(r'https?:|@|\d{6}',n)):return
    if k=='p' and len(n)<3:n='ফিলিং স্টেশন'
    x,y=tm(lon,lat);key=(round(x/12),round(y/12),n)
    if key in seen:return
    seen.add(key);out.append([round(-x,1),round(y,1),k,n])
for x,z,k,n,b in j['pois']:
    if k=='w':continue
    t=(n+b).lower();kk=k
    if k=='g':
        if re.search(r'mosque|mosjid|masjid|মসজিদ',t):kk='q'
        elif re.search(r'school|college|university|madrasa|স্কুল|কলেজ|বিদ্যালয়|মাদ্রাসা|institute',t):kk='e'
        elif re.search(r'\bbank\b|atm|ব্যাংক|\bebl\b|dbbl',t):kk='k'
        elif re.search(r'police|thana|থানা',t):kk='o'
    add(LA-z/K/KZ,LO+x/K/KX,kk,b or n,False)
rd=lambda f:json.load(gzip.open(f'{G}/{f}.json.gz'))
for f,k in(('railway_stations','r'),('bus_terminals','b'),('universities','e'),('tourist_places','t'),('hatbazars','h'),('airports','a')):
    for q in rd(f):
        if q.get('latitude') and q.get('coordinate_precision') not in('approximate_area','district','upazila'):add(float(q['latitude']),float(q['longitude']),k,q.get('name_bn') or q.get('name_en'))
json.dump(out,open(OUT,'w'),ensure_ascii=False);import collections;print(len(out),collections.Counter(q[2] for q in out))
