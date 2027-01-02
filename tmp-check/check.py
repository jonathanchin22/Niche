import json,math,re,sys,os,urllib.request,urllib.parse,time
from collections import defaultdict
from difflib import SequenceMatcher
import duckdb
sys.path.insert(0,'scripts/overture')
from export import latest_release
rows=json.load(open('tmp-check/places.json'))
rel=latest_release();print('RELEASE',rel)
con=duckdb.connect();con.execute("INSTALL httpfs; LOAD httpfs; CREATE OR REPLACE SECRET o (TYPE S3, KEY_ID '', SECRET '', REGION 'us-west-2');")
cells=defaultdict(list)
for r in rows: cells[(math.floor(r[5]/1.5),math.floor(r[6]/1.5))].append(r)
pois=[]
for c,rs in cells.items():
    la=[r[5] for r in rs];ln=[r[6] for r in rs];b=.004
    q=con.execute(f"""select id,names.primary,operating_status,confidence,bbox.ymin,bbox.xmin,addresses[1].freeform,taxonomy.primary,
      list_max(list_transform(sources,x->x.update_time)),list_distinct(list_transform(sources,x->x.dataset))
      from read_parquet('s3://overturemaps-us-west-2/release/{rel}/theme=places/type=place/*',hive_partitioning=1)
      where bbox.xmin between ? and ? and bbox.ymin between ? and ? and names.primary is not null""",[min(ln)-b,max(ln)+b,min(la)-b,max(la)+b]).fetchall()
    print('CELL',c,len(rs),len(q),flush=True);pois+=q
by={p[0]:p for p in pois};grid=defaultdict(list)
for p in pois: grid[(round(p[4]*250),round(p[5]*250))].append(p)
STOP=re.compile(r"\b(the|tea|cafe|café|coffee|boba|house|shop|milk|bar|co|and|irvine)\b|[^a-z0-9 ]")
core=lambda s:re.sub(r'\s+',' ',STOP.sub(' ',s.lower())).strip()
def sim(a,b):
    x,y=core(a),core(b)
    if x and y:
        if x==y: return 1
        if min(len(x),len(y))>=4 and (x.startswith(y) or y.startswith(x)): return .92
        return SequenceMatcher(None,x,y).ratio()
    return SequenceMatcher(None,a.lower(),b.lower()).ratio()
def dist(a,b,c,d): return math.hypot((a-c)*111320,(b-d)*111320*math.cos(math.radians(a)))
osm={}
ids=[r[7] for r in rows if r[7].startswith('osm_')]
for k in range(0,len(ids),400):
    g=defaultdict(list)
    for i in ids[k:k+400]:
        _,t,n=i.split('_');g[t].append(n)
    q='[out:json][timeout:120];('+''.join(f"{t}(id:{','.join(v)});" for t,v in g.items())+');out tags meta;'
    for u in ('https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter')*2:
        try:
            e=json.load(urllib.request.urlopen(urllib.request.Request(u,urllib.parse.urlencode({'data':q}).encode(),{'User-Agent':'niche-place-check/1.0 (github.com/jonathanchin22/Niche)'}),timeout=180))['elements'];break
        except Exception as x: print('OVERPASS',u,x);time.sleep(20);e=None
    if e is None: print('OSM batch failed');continue
    for x in e: osm[f"osm_{x['type']}_{x['id']}"]=x
    for i in ids[k:k+400]: osm.setdefault(i,None)
out=[]
for r in rows:
    pid,app,name,addr,city,la,ln,ext=r[:8]
    near=[]
    for dy in(-1,0,1):
        for dx in(-1,0,1):
            for p in grid[(round(la*250)+dy,round(ln*250)+dx)]:
                d=dist(la,ln,p[4],p[5])
                if d<150:
                    s=sim(name,p[1])
                    if s>=.8: near.append((p,round(s,2),round(d)))
    near.sort(key=lambda x:(-x[1],x[2]))
    own=by.get(ext[4:]) if ext.startswith('ovm_') else None
    o=osm.get(ext,'unchecked') if ext.startswith('osm_') else None
    def f(p): return [p[1],p[2],round(p[3] or 0,2),str(p[8])[:10],p[7]]
    out.append(dict(id=pid,app=app,name=name,addr=addr,city=city,ext=ext,own=f(own) if own else None,
      near=[f(p)+[s,d] for p,s,d in near[:4]],
      osm=None if ext[0:3]!='osm' else ('gone' if o is None else o if o=='unchecked' else {'ts':o.get('timestamp','')[:10],'name':o.get('tags',{}).get('name'),'life':{k:v for k,v in o.get('tags',{}).items() if re.match('disused|abandoned|was|closed|vacant|end_date|demolished|check_date|opening_hours$|shop|amenity',k)}})))
import gzip,base64
print('STATUS',con.execute("select 1").fetchall())
b=base64.b64encode(gzip.compress(json.dumps(out,separators=(',',':'),ensure_ascii=False).encode(),9)).decode()
for i in range(0,len(b),3000): print('DATA|'+b[i:i+3000])
print('END',len(b))
