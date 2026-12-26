"""Render a shaded relief atlas, bookmark maps and a province color table from the same grid."""
from world import *
import math
world=np.load(WORK/'world.npz')
p,h,r=world['p'],world['h'],world['r']
pos=json.loads((WORK/'positions.json').read_text())
out=WORK/'resources'
book=out/'gfx/interface/bookmarks'
book.mkdir(exist_ok=True,parents=True)
scenes=out/'gfx/interface/illustrations/event_scenes'
scenes.mkdir(exist_ok=True,parents=True)
for stem in ['bell','storm','hall']:
    # Transcode the original scene at its native resolution for the game.
    Image.open(ROOT/f'art/{stem}.png').convert('RGB').save(scenes/f'tf_{stem}.dds')
def rgb(val):return tuple(bytes.fromhex(val[1:]))
def gradient(a,x,y):return (1-a[...,None])*np.array(x)+a[...,None]*np.array(y)
def edge(grid):return (grid!=np.roll(grid,1,0))|(grid!=np.roll(grid,1,1))
ocean=r==0
d=nd.distance_transform_edt(ocean)
base=gradient(np.clip(np.exp(-d/37),0,1),(13,32,49),(57,112,121))
base+=np.sin(d[...,None]*.56)*np.clip(1-d[...,None]/48,0,None)*9
colors=np.array([(0,0,0)]+[rgb(k['color']) for k in REALMS])
land=colors[r]*.84+np.array([27,16,5])
slope_y,slope_x=np.gradient(nd.gaussian_filter(h.astype('f'),1.6))
light=1+np.clip((slope_x+slope_y)*.00032,-.48,.36)
land=land*light[...,None]+np.maximum(h.astype('f')-11500,0)[...,None]*.006
land*=1-.17*edge((p-1)//4)[...,None]-.13*edge((p-1)//16)[...,None]
img=np.where(ocean[...,None],base,land)
img+=noise(90)[...,None]*3+noise(1)[...,None]*3.2
img[nd.binary_dilation(edge(r))]=[34,36,38]
img[edge(r)]=[226,203,148]
paper=Image.fromarray(img.clip(0,255).astype('uint8'))
ink='#12202b';gold='#efce8a';ivory='#fff2c9'
def font(style,size):
    return ImageFont.truetype('C:/Windows/Fonts/'+style,size)
def label(draw,x,y,s,f='simkai.ttf',size=28,fill=ivory,stroke=2):
    draw.text((x,y),s,anchor='mm',font=font(f,size),fill=fill,stroke_width=stroke,stroke_fill=ink)
def compass(draw,x,y):
    for radius in [31,35,48]:
        draw.ellipse((x-radius,y-radius,x+radius,y+radius),outline='#b2955b',width=1)
    for n in range(8):
        a=math.pi*n/4
        def point(angle,rad):
            return (x+math.cos(angle)*rad,y+math.sin(angle)*rad)
        front=point(a,60 if n%2==0 else 30)
        draw.polygon([front,point(a-1,10),(x,y)],gold)
        draw.polygon([front,point(a+1,10),(x,y)],'#775837',outline=gold)
    label(draw,x,y-72,'N','palab.ttf',15,gold,1)
def border(draw):
    for off,color in [(12,'#b28f55'),(16,'#765d3b')]:
        draw.rectangle((off,off,W-1-off,H-1-off),outline=color)
    for x in (14,W-15):
        for y in (14,H-15): draw.polygon([(x-8,y),(x,y-8),(x+8,y),(x,y+8)],gold)
def crest(draw,x,y):
    draw.ellipse((x-9,y-9,x+9,y+9),fill=ink,outline=gold,width=2)
    draw.polygon([(x,y-6),(x+4,y),(x,y+6),(x-4,y)],ivory)
atlas=paper.copy()
draw=ImageDraw.Draw(atlas)
border(draw);compass(draw,1915,879)
label(draw,180,66,'沉 钟 之 海',size=44)
label(draw,180,108,'T I D E F A L L    /    1 0 6 6','pala.ttf',17,gold,0)
label(draw,1032,504,'沉   钟   海',size=29,fill='#c5dacd',stroke=1)
label(draw,1032,536,'S E A   O F   B E L L S','palai.ttf',14,gold,0)
label(draw,278,966,'◆  王都    ──  国界     ·     诸王历 1066 年 秋','msyh.ttc',17,gold,0)
centers=[]
for i,k in enumerate(REALMS):
    capital=pos[i*64]
    x,y=capital['x'],capital['y']
    m=r==i+1
    sy,sx=np.unravel_index(np.argmax(nd.distance_transform_edt(m)+np.minimum(np.hypot(X-x,Y-y),130)*.48),m.shape)
    sx,sy=int(sx),int(sy)
    centers.append([sx,sy])
    label(draw,sx,sy,k['zh'],size=49,stroke=3)
    label(draw,sx,sy+38,k['en'].upper(),'palab.ttf',17,ivory,1)
    crest(draw,x,y)
    label(draw,x,y-25,k['capital'],'msyh.ttc',19,ivory,2)
atlas.save(ROOT/'Tidefall.png')
atlas.resize((1200,600),Image.Resampling.LANCZOS).save(WORK/'preview.png')
# A separate, label-free selection map. Each character has a transparent realm highlight.
bookmark=Image.new('RGB',(1920,1080),ink)
bookmark.paste(paper.resize((1920,960),Image.Resampling.LANCZOS),(0,60))
for group in ['west','east','roam']:
    bookmark.save(book/f'bm_tf_{group}.dds',pixel_format='DXT1')
# Camps have a point of origin but own no part of a kingdom.
for index,key in [(0,'cutcord'),(256,'lantern'),(384,'newcomer')]:
    px,py=pos[index]['x']*.9375,pos[index]['y']*.9375+60
    overlay=Image.new('RGBA',(1920,1080),(0,0,0,0))
    pen=ImageDraw.Draw(overlay)
    for radius,alpha in [(56,125),(41,192),(28,238)]:
        pen.ellipse((px-radius,py-radius,px+radius,py+radius),outline=(255,224,137,alpha),width=3)
    overlay.save(book/f'bm_tf_roam_tf_bm_{key}.dds',pixel_format='DXT5')
for i,k in enumerate(REALMS):
    side='west' if i in (0,1,6,7) else 'east'
    mask=np.where(r==i+1,94,0).astype('uint8')
    mask[nd.binary_dilation(edge((r==i+1).astype('uint8')),iterations=2)]=244
    overlay=Image.new('RGBA',(1920,1080),(255,221,134,0))
    overlay.paste(Image.new('RGBA',(1920,960),(255,221,134,255)),(0,60),Image.fromarray(mask).resize((1920,960)))
    overlay.save(book/f'bm_tf_{side}_tf_bm_{k["id"]}.dds',pixel_format='DXT5')
(WORK/'centers.json').write_text(json.dumps(centers))
# Permute integers into a unique 24-bit palette. Zero is reserved by the engine.
palette=np.arange(int(p.max())+1,dtype='uint32')*0x4f6cdd
table=np.stack([(palette>>16)&255,(palette>>8)&255,palette&255],axis=1).astype('uint8')
Image.fromarray(table[p]).save(WORK/'provinces.png')
(WORK/'palette.json').write_text(json.dumps(table.tolist()))
print('Realm centers',centers)
