"""Tidefall world generator. No vanilla pixels or world identifiers are used."""
from pathlib import Path
import numpy as np
import json, sys
from PIL import Image,ImageDraw,ImageFont
sys.path.insert(0, str(Path(__file__).resolve().parents[3]/'.appdata/tidefall-libs'))
from scipy import ndimage as nd
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra

ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/'work'
WORK.mkdir(exist_ok=True)
REALMS=json.loads((ROOT/'tools/realms.json').read_text(encoding='utf8'))
H,W=1024,2048
rng=np.random.default_rng(1711066)
Y,X=np.mgrid[:H,:W].astype(np.float32)
# Eight courts around an inland sea with a southern passage between the two rival salt ports.
SEATS=[(378,298),(737,196),(1155,196),(1576,257),(1720,550),(1415,780),(773,790),(365,631)]
def noise(step):
    a=Image.fromarray(rng.normal(size=(max(2,H//step),max(2,W//step))).astype('f'))
    return np.asarray(a.resize((W,H),Image.Resampling.BICUBIC))
def largest(mask):
    a,_=nd.label(mask)
    return a==(1+np.argmax(np.bincount(a.ravel())[1:]))
def landform():
    x=X+34*noise(95)+8*noise(24)
    y=Y+21*noise(76)+6*noise(20)
    def hill(cx,cy,sx,sy,tilt=0):
        return np.sqrt(((x-cx)/sx)**2+((y-cy-(x-cx)*tilt)/sy)**2)
    def combine(areas):
        return np.maximum.reduce([(1-hill(*params))*min(params[2:4]) for params in areas])
    shelf=combine([(391,338,302,174,-.31),(415,503,250,282,.5),(606,223,317,142,-.2),
                   (856,237,345,142,.21),(1140,192,302,135,-.21),(1448,247,348,159,.26),
                   (1685,366,200,210,-.47),(1710,583,253,156,-.12),(1515,688,238,141,-.54),
                   (1342,782,235,134,-.1),(360,668,238,154,.1),(618,736,283,157,.36),
                   (838,817,193,113,-.38),(997,711,154,102,-.46),(1268,644,104,165,.6),
                   (645,385,153,68,.46),(1558,415,134,110,-.65),(895,373,100,78,-.34)])
    coves=combine([(969,520,258,108,-.15),(1434,520,123,89,-.39),(667,593,144,103,.28),
                   (267,511,93,42,-.09),(500,172,85,39,-.6),(1810,717,118,46,-.32),
                   (832,638,139,61,-.4),(1095,743,47,183,0),(1459,846,79,44,-.55)])
    coast=np.minimum(shelf,-coves)+10*noise(15)+5*noise(7)+2*noise(3)+.55*noise(1)
    land=largest(coast>0)
    land=nd.binary_closing(land,iterations=3)
    land=nd.binary_opening(land,iterations=3)
    land=~largest(~largest(land))
    land=nd.median_filter(land.astype('u1'),size=3)>0
    land=~largest(~largest(land))
    dist=nd.distance_transform_edt(land)
    depth=nd.distance_transform_edt(~land)
    ridges=abs(noise(60)+.43*noise(28)+.16*noise(11)+.08*noise(4))
    strength=np.maximum.reduce([np.exp(-hill(*p)**2) for p in [
        (1198,173,309,102,-.16),(365,652,239,75,.16),(516,378,102,154,-.5),
        (1396,703,165,70,.6),(1870,530,110,57,-.4),(755,242,124,92,-.3)]])
    hills=2100+1100*noise(95)+550*noise(24)+320*noise(10)+110*noise(3)
    peaks=22500*strength*np.exp(-1.9*ridges)+strength*4900
    elev=np.where(land,4550+np.clip(dist/46,0,1)**.72*np.clip(peaks+hills,160,32800),
                  np.maximum(200,3370-45*depth+100*noise(40)))
    return land,elev.astype('uint16')

def graph(mask,friction):
    # Eight directions, no movement across two water corners. Work in one connected component.
    num=np.full(mask.shape,-1,dtype=np.int32)
    num[mask]=np.arange(mask.sum())
    Y0,X0=np.where(mask)
    rows=[];cols=[];cost=[]
    for dy,dx in [(0,1),(1,0),(1,1),(-1,1)]:
        y,x=Y0+dy,X0+dx
        ok=(y>=0)&(y<mask.shape[0])&(x<mask.shape[1])
        y,x,y0,x0=y[ok],x[ok],Y0[ok],X0[ok]
        ok=mask[y,x] & (mask[y0,x] | mask[y,x0])
        y,x,y0,x0=y[ok],x[ok],y0[ok],x0[ok]
        rows.append(num[y0,x0]);cols.append(num[y,x])
        cost.append((friction[y,x]+friction[y0,x0])*np.hypot(dy,dx)*.5)
    return csr_matrix((np.concatenate(cost),(np.concatenate(rows),np.concatenate(cols))),shape=(mask.sum(),)*2),np.stack([Y0,X0],axis=1)
def partition(mask,friction,n,seats=None):
    graph_,pts=graph(mask,friction)
    def near(pos,ix=None):
        if ix is None: ix=np.arange(len(pts))
        return ix[np.argmin(((pts[ix]-pos)**2).sum(axis=1))]
    def assign(seeds):
        d,p,src=dijkstra(graph_,directed=False,indices=seeds,min_only=True,return_predecessors=True)
        lookup=np.zeros(len(pts),dtype=int)
        lookup[seeds]=np.arange(len(seeds))
        return lookup[src],d
    if seats is not None:
        seeds=[near([y/4,x/4]) for x,y in seats]
    elif n==4:
        seeds=[near(pts.mean(axis=0))]
        for j in range(n-1):
            dist=assign(seeds)[1]
            seeds.append(int(np.argmax(dist)))
    else:
        seeds=rng.choice(len(pts),n,replace=False)
    for _ in range(3 if seats is None else 1):
        owner,_=assign(seeds)
        updated=[]
        for j in range(n):
            ix=np.flatnonzero(owner==j)
            pos=pts[ix].mean(axis=0)
            if seats is not None: pos=.55*pos+.45*np.array(seats[j][::-1])/4
            updated.append(near(pos,ix))
        seeds=updated
    owner,_=assign(seeds)
    labels=np.zeros_like(mask,dtype=np.int32)
    labels[mask]=owner+1
    return labels

def components(a):
    boxes=nd.find_objects(a)
    for i,box in enumerate(boxes,1):
        assert box, ('missing',i)
        yield i,box,a[box]==i

def repair(a):
    # Assign disconnected specks to an adjacent province. Never introduce a new disconnected pixel.
    for i,box,m in components(a):
        lab,n=nd.label(m)
        if n>1:
            keep=np.bincount(lab.ravel())[1:].argmax()+1
            a[box][m & (lab!=keep)]=0
    while not a.all():
        y,x=np.where(a==0)
        a[y,x]=np.maximum.reduce([a[np.clip(y+dy,0,H-1),np.clip(x+dx,0,W-1)] for dy,dx in ((1,0),(0,1),(-1,0),(0,-1))])
    return a

def districts(land):
    small=largest(land[2::4,2::4])
    small=~largest(~small)
    friction=(1+.22*np.clip(noise(31),-2,2)+.12*noise(10))[2::4,2::4].clip(.25,2)
    grid=partition(small,friction,8,SEATS)
    for _ in range(3):
        dst=np.zeros_like(grid)
        for i,box,m in components(grid):
            m=largest(m)
            sub=partition(m,friction[box],4)
            dst[box][m]=sub[m]+4*(i-1)
        grid=dst
    sea=partition(~small,friction,117)
    grid[~small]=sea[~small]+512
    # Add organically varying contour detail without moving the coastline.
    iy=(Y+3.2*noise(19)+1.6*noise(6)+.42*noise(2)).astype(int).clip(0,H-1)//4
    ix=(X+3.2*noise(19)+1.6*noise(6)+.42*noise(2)).astype(int).clip(0,W-1)//4
    a=grid[iy,ix]
    for sel in (land,~land):
        ok=(a>0)&((a<=512) if sel is land else (a>512))&sel
        coords=nd.distance_transform_edt(~ok,return_distances=False,return_indices=True)
        a[sel]=a[coords[0][sel],coords[1][sel]]
    a=repair(a)
    for _ in range(12):
        p,q,r,s=a[:-1,:-1],a[:-1,1:],a[1:,:-1],a[1:,1:]
        crosses=(p!=q)&(p!=r)&(p!=s)&(q!=r)&(q!=s)&(r!=s)
        if not np.any(crosses):break
        y,x=np.where(crosses)
        a[y+1,x+1]=a[y,x+1]
        repair(a)
    assert not crosses.any()
    assert all(nd.label(m)[1]==1 for i,box,m in components(a))
    # Place royal capitals next to the inner sea if the realm borders it.
    coast=nd.binary_dilation(a>512)&(a<=512)
    rename=np.arange(a.max()+1)
    for i,(sx,sy) in enumerate(SEATS):
        mask=(a>64*i)&(a<=64*(i+1))
        near=(X-sx)**2+(Y-sy)**2
        candidates=np.unique(a[mask&coast])
        assert len(candidates)>0
        choice=min(candidates,key=lambda j:near[(a==j)&coast].min())-1-i*64
        for v in range(64): rename[1+64*i+v]=1+64*i+(v^choice)
    return rename[a].astype('int32')

def generate():
    land,elev=landform()
    a=districts(land)
    elev=np.where(a>512,np.minimum(elev,3380),np.maximum(elev,4550)).astype('uint16')
    kingdom=np.where(a<=512,(a-1)//64+1,0).astype('uint8')
    coast=nd.binary_dilation(a>512)&(a<=512)
    positions=[]
    for i,box,m in components(a):
        y,x=np.unravel_index(nd.distance_transform_edt(np.pad(m,1))[1:-1,1:-1].argmax(),m.shape)
        y,x=int(y+box[0].start),int(x+box[1].start)
        if i<=512:
            part=elev[max(0,y-8):y+9,max(0,x-8):x+9]
            f=nd.gaussian_filter(part.astype('f'),4)
            cy,cx=np.mgrid[-8:9,-8:9]
            t=np.clip(1-np.hypot(cy,cx)/8,0,1)
            t=t*t*(3-2*t)
            part[:]=np.where(part>3932,np.clip(f,4500,15500)*t+part*(1-t),part)
        positions.append(dict(id=i,x=x,y=y,z=H-y-1,pixels=int(m.sum()),alt=int(elev[y,x]),
                              coast=bool(np.any(coast[box]&m))))
    for n in (4,16,64,512):
        assert all(nd.label(m)[1]==1 for i,box,m in components(np.where(a<=512,(a-1)//n+1,0))),n
    assert nd.label(a>512)[1]==1 and np.array_equal(elev>3932,a<=512)
    np.savez_compressed(WORK/'world.npz',p=a,h=elev,r=kingdom)
    (WORK/'positions.json').write_text(json.dumps(positions),encoding='utf8')
    print('Province sizes:',np.percentile([v['pixels'] for v in positions[:512]],[0,10,50,90,100]))
    print('Seats:',[(p['x'],p['y']) for p in positions[:512:64]])
    print('Kingdom areas',np.bincount(kingdom.ravel()))
    print('Coasts:',len([v for v in positions if v['coast']]))
if __name__=='__main__':generate()
