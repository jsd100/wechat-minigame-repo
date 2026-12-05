#!/usr/bin/env python3
"""Generate Task 0 spike art from the approved A-direction concept sheets.

This is NOT a raw-AI import path: every output is alpha-matted, de-blooded,
de-golded where required, re-colored, and written with explicit pivots. The
manifest records generated-clean.
"""
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageChops, ImageOps
import random, math, json, os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CON = ROOT.parents[1] / 'docs/superpowers/specs/assets/one-cut/concepts'
OUT = ROOT / 'assets/resources/spike'
for d in ['hero','enemy','background','vfx','ui']:
    (OUT/d).mkdir(parents=True, exist_ok=True)
rng = random.Random(20261204)

def smoothstep(edge0, edge1, x):
    t = max(0.0, min(1.0, (x-edge0)/(edge1-edge0)))
    return t*t*(3-2*t)

def alpha_from_lum(im, lo=200, hi=242):
    """Paper -> alpha 0, ink -> alpha 1; gold kept."""
    px = im.convert('RGB').load(); w,h = im.size
    out = Image.new('RGBA',(w,h),(0,0,0,0)); op = out.load()
    for y in range(h):
        for x in range(w):
            r,g,b = px[x,y]
            lum = 0.299*r+0.587*g+0.114*b
            a = 1.0 - smoothstep(lo, hi, lum)
            gold = (r>105 and r>g+8 and g>b+8 and r-b>28)
            red = (r>85 and r>g*1.35 and r>b*1.35 and g<115 and b<95)
            if gold: a = max(a, 0.92)
            if red: a = 0.0
            if not gold:
                a = 0.0 if a < 0.30 else min(1.0, (a - 0.30) / 0.30)
            if a < 0.04: a = 0.0
            # keep ink RGB near-black; gold pixels retain their colour
            if gold:
                op[x,y] = (r,g,b,int(255*a))
            else:
                # deepen ink; retain a little wash variation
                k = max(0.0, min(1.0, (lum/255.0)))
                v = int(16 + 28*k)
                op[x,y] = (v,v,v,int(255*a))
    return out

def bbox_alpha(im, th=18):
    a = im.split()[-1].point(lambda p: 255 if p>th else 0)
    return a.getbbox()


def remove_thin_vertical(im, max_w=14, min_h=260):
    """Remove panel-border / scan-line artifacts from an alpha matte."""
    from collections import deque
    a=im.split()[-1]; w,h=a.size; px=a.load(); seen=set()
    for y in range(h):
        for x in range(w):
            if px[x,y] <= 40 or (x,y) in seen: continue
            q=deque([(x,y)]); seen.add((x,y)); pts=[]
            while q:
                cx,cy=q.popleft(); pts.append((cx,cy))
                for nx,ny in ((cx+1,cy),(cx-1,cy),(cx,cy+1),(cx,cy-1)):
                    if 0<=nx<w and 0<=ny<h and (nx,ny) not in seen and px[nx,ny]>40:
                        seen.add((nx,ny)); q.append((nx,ny))
            xs=[p[0] for p in pts]; ys=[p[1] for p in pts]
            bw=max(xs)-min(xs)+1; bh=max(ys)-min(ys)+1
            if bw<=max_w and bh>=min_h:
                for cx,cy in pts: px[cx,cy]=0
    return im


def keep_largest_component(im, th=30):
    """Drop detached paper/wash rectangles; keep the monster silhouette."""
    from collections import deque
    a=im.getchannel('A'); w,h=a.size; px=a.load(); seen=set(); best=[]
    for y in range(h):
        for x in range(w):
            if px[x,y]<=th or (x,y) in seen: continue
            q=deque([(x,y)]); seen.add((x,y)); pts=[]
            while q:
                cx,cy=q.popleft(); pts.append((cx,cy))
                for nx,ny in ((cx+1,cy),(cx-1,cy),(cx,cy+1),(cx,cy-1)):
                    if 0<=nx<w and 0<=ny<h and (nx,ny) not in seen and px[nx,ny]>th:
                        seen.add((nx,ny)); q.append((nx,ny))
            if len(pts)>len(best): best=pts
    keep=set(best)
    for y in range(h):
        for x in range(w):
            if (x,y) not in keep: px[x,y]=0
    return im

def clear_border_columns(im, edge=32, ratio=0.45):
    a=im.split()[-1]; w,h=a.size; px=a.load(); b=a.getbbox()
    if not b: return im
    x0,y0,x1,y1=b; bh=max(1,y1-y0)
    for x in list(range(x0,min(w,x0+edge)))+list(range(max(x0,x1-edge),x1)):
        cnt=sum(1 for y in range(y0,y1) if px[x,y]>40)
        if cnt>bh*ratio:
            for y in range(h): px[x,y]=0
    return im

def place_on_canvas(im, canvas=(640,720), scale_h=None, bottom=690, cx=320):
    b = bbox_alpha(im)
    if not b: raise RuntimeError('empty alpha')
    im = im.crop(b)
    if scale_h:
        s = scale_h / im.height
        im = im.resize((max(1,int(im.width*s)), scale_h), Image.LANCZOS)
    out = Image.new('RGBA', canvas, (0,0,0,0))
    x = cx - im.width//2
    y = bottom - im.height
    out.alpha_composite(im, (x,y))
    out = clear_border_columns(out)
    # hard-clear the 10px panel-border strip at the alpha bbox's left edge
    aa=out.getchannel('A'); bb=aa.getbbox()
    if bb:
        pp=aa.load()
        for x in range(bb[0], min(out.width, bb[0]+28)):
            for y in range(out.height): pp[x,y]=0
        out.putalpha(aa)
    return out

# ---------------------------------------------------------------------------
# 1) hero: three clean full-body poses from the approved 3-panel sheet
# ---------------------------------------------------------------------------
hero_sheet = Image.open(CON/'ink-hero-sheet.jpg').convert('RGB')
panels = [(18, 250, 452, 930), (470, 250, 900, 930), (930, 250, 1388, 930)]
hero_names = ['hero_idle','hero_dash','hero_slash']
hero_cuts = []
for (x0,y0,x1,y1) in panels:
    crop = hero_sheet.crop((x0,y0,x1,y1))
    a = remove_thin_vertical(alpha_from_lum(crop, 198, 240))
    hero_cuts.append(a)
# one shared scale; first pose sets the character height
b0 = bbox_alpha(hero_cuts[0]); base_h = b0[3]-b0[1]
target_h = 560
for name, im in zip(hero_names, hero_cuts):
    out = place_on_canvas(im, (640,720), scale_h=target_h, bottom=690, cx=320)
    out.save(OUT/'hero'/f'{name}.png')
    print('hero', name, out.size, bbox_alpha(out))

# ---------------------------------------------------------------------------
# 2) enemy: body + cinnabar core, clean red splatter, split halves
# ---------------------------------------------------------------------------
en = Image.open(CON/'ink-enemies.jpg').convert('RGB')
# first monster occupies roughly x 40..470, y 430..910
ec = en.crop((30, 380, 500, 940))
# find red core before alpha conversion
px = ec.load(); w,h = ec.size
red_pts=[]
for y in range(h):
    for x in range(w):
        r,g,b = px[x,y]
        if r>80 and r>g*1.4 and r>b*1.4 and g<100 and b<90:
            red_pts.append((x,y))
alpha_e = remove_thin_vertical(alpha_from_lum(ec, 196, 240))
# isolate the monster: exclude the paper-wash rectangle and the detached sword
from PIL import ImageDraw as _ID
_poly=[(38,250),(92,140),(200,84),(325,96),(432,176),(466,330),(440,480),(342,536),(150,536),(54,448),(28,304)]
_mask=Image.new('L',alpha_e.size,0); _ID.Draw(_mask).polygon(_poly,fill=255)
alpha_e.putalpha(ImageChops.multiply(alpha_e.getchannel('A'),_mask))
# body: remove red entirely (black fill) so core overlay owns it
ep = alpha_e.load()
for y in range(h):
    for x in range(w):
        r,g,b = px[x,y]
        if r>80 and r>g*1.4 and r>b*1.4 and g<100 and b<90:
            ep[x,y] = (16,16,16,0)
alpha_e = keep_largest_component(alpha_e)
body = place_on_canvas(alpha_e, (640,560), scale_h=430, bottom=535, cx=320)
body.save(OUT/'enemy'/'enemy_body.png')
print('enemy body', bbox_alpha(body), 'red pts', len(red_pts))
# core sprite: red mask bbox, circular soft alpha, cinnabar
# core is the red cluster near the monster's centre; ignore blood spatter at feet
core_pts=[(x,y) for (x,y) in red_pts if (x-166)**2 + (y-231)**2 < 65**2]
if core_pts:
    xs=[p[0] for p in core_pts]; ys=[p[1] for p in core_pts]
    cx0,cy0 = (min(xs)+max(xs))//2, (min(ys)+max(ys))//2
    rad = max(18, min(40, int(max(max(xs)-min(xs), max(ys)-min(ys))*0.62)))
    core = Image.new('RGBA',(128,128),(0,0,0,0)); cp=core.load()
    for y in range(128):
        for x in range(128):
            dx=(x-64)/rad; dy=(y-64)/rad; d=math.sqrt(dx*dx+dy*dy)
            if d<1.0:
                a = int(255*(1-smoothstep(0.68,1.0,d)))
                # cinnabar #C8402F with darker rim
                cp[x,y]=(200,64,47,a)
    core.save(OUT/'enemy'/'enemy_core.png')
    print('core center', cx0,cy0,'rad',rad,'pts',len(core_pts))
else:
    print('WARN no core red cluster found')
# split halves: diagonal cut through body, each half gets edge ink
b = bbox_alpha(body)
body_c = body.crop(b)
w2,h2 = body_c.size
left = Image.new('RGBA',(w2,h2),(0,0,0,0)); right = Image.new('RGBA',(w2,h2),(0,0,0,0))
lp=left.load(); rp=right.load(); bp=body_c.load()
for y in range(h2):
    cut = int(w2*0.46 + (y-h2*0.45)*0.18)
    for x in range(w2):
        if x < cut: lp[x,y]=bp[x,y]
        else: rp[x,y]=bp[x,y]
# add thin gold/ink cut edge
for y in range(h2):
    cut = int(w2*0.46 + (y-h2*0.45)*0.18)
    for x in range(max(0,cut-2), min(w2,cut+2)):
        lp[x,y]=(216,162,74,180)
        rp[x,y]=(216,162,74,180)
left.save(OUT/'enemy'/'enemy_half_l.png'); right.save(OUT/'enemy'/'enemy_half_r.png')

# ---------------------------------------------------------------------------
# 3) background: de-golded / de-redded clean plates, 3 parallax layers
# ---------------------------------------------------------------------------
bg = Image.open(CON/'ink-background.jpg').convert('RGB')
bg = bg.resize((750,1334), Image.LANCZOS)
# global desaturation kills the AI-gold/red while preserving ink wash
bg = ImageEnhance.Color(bg).enhance(0.10)
bg = ImageEnhance.Contrast(bg).enhance(0.88)
# paper tint: map near-white to #F3EBDD, keep dark ink
p = bg.load()
for y in range(bg.height):
    for x in range(bg.width):
        r,g,b = p[x,y]
        if r>170 and g>160 and b>145:
            # blend toward warm paper
            t = min(1.0,(r-170)/70)
            p[x,y] = (int(r*(1-t)+243*t), int(g*(1-t)+235*t), int(b*(1-t)+221*t))
# kill the AI gate-lamp white glow (must not outshine gold)
for y in range(260,560):
    for x in range(300,620):
        r,g,b = p[x,y]
        if r>225 and g>218 and b>205:
            p[x,y]=(198,190,176)
# far: full plate, softer
far = bg.filter(ImageFilter.GaussianBlur(0.6))
far = ImageEnhance.Contrast(far).enhance(0.92)
far.save(OUT/'background'/'bg_far.png')
# mid: central 80% plate with feathered side/top mask, used only for depth
mid = bg.resize((int(750*1.06), int(1334*1.06)), Image.LANCZOS).crop((20,20,750+20,1334+20))
mask = Image.new('L',(mid.width,mid.height),0); md=mask.load()
cx,cy = mid.width*0.55, mid.height*0.52
for y in range(mid.height):
    for x in range(mid.width):
        dx=(x-cx)/(mid.width*0.62); dy=(y-cy)/(mid.height*0.55)
        d=math.sqrt(dx*dx+dy*dy)
        md[x,y]=int(255*(1-smoothstep(0.55,1.0,d)))
mid.putalpha(mask)
mid.save(OUT/'background'/'bg_mid.png')
# near: edge/bottom frame, very dark; only bamboo/rocks at edges
near = ImageEnhance.Brightness(bg).enhance(0.55)
mask = Image.new('L',(750,1334),0); nd=mask.load()
for y in range(1334):
    for x in range(750):
        left = 1-smoothstep(0.0, 0.22, x/750)
        right = smoothstep(0.78, 1.0, x/750)
        bottom = smoothstep(0.78, 1.0, y/1334)
        v = max(left*0.9, right*0.9, bottom*0.65)
        nd[x,y]=int(255*v)
near.putalpha(mask)
near.save(OUT/'background'/'bg_near.png')

# ---------------------------------------------------------------------------
# 4) paper texture, tileable 512
# ---------------------------------------------------------------------------
P=512
paper = Image.new('RGB',(P,P),(243,235,221)); pp=paper.load()
for y in range(P):
    for x in range(P):
        n = rng.uniform(-9,9) + 4*math.sin((x*2.1+y*0.7)/19.0) + 3*math.sin((x*0.4-y*1.7)/11.0)
        pp[x,y]=(max(0,min(255,int(243+n))), max(0,min(255,int(235+n*0.9))), max(0,min(255,int(221+n*0.8))))
# fibers
d=ImageDraw.Draw(paper)
for i in range(260):
    x,y=rng.randrange(P),rng.randrange(P); ln=rng.randint(6,42); ang=rng.uniform(-0.25,0.25)
    d.line([(x,y),(x+ln*math.cos(ang),y+ln*math.sin(ang))], fill=(225+rng.randint(-6,6),216+rng.randint(-6,6),200+rng.randint(-6,6)), width=1)
paper.save(OUT/'paper_tex.png')
paper.save(OUT/'ui'/'paper_tex.png')

# ---------------------------------------------------------------------------
# 5) gold dry-brush stroke, arc, particle
# ---------------------------------------------------------------------------
def gold_stroke(w=512,h=96,name='gold_stroke.png'):
    # bristle mask: many fine, slightly chaotic strands, tapered at both ends
    mask=Image.new('L',(w,h),0); md=ImageDraw.Draw(mask)
    for k in range(46):
        y0 = h*0.5 + rng.gauss(0, h*0.075)
        pts=[]
        for i in range(40):
            t=i/39.0
            x=t*w
            yy = y0 + math.sin(t*math.pi*2.4 + k*0.7)*h*0.022 + rng.uniform(-1.4,1.4)
            pts.append((x,yy))
        wid = 1 if k%3 else 2
        md.line(pts, fill=255, width=wid, joint='curve')
    # taper ends and edges
    px=mask.load()
    for y in range(h):
        for x in range(w):
            t=x/(w-1)
            taper = math.sin(math.pi*t)**0.28
            vy = 1.0 - abs((y-h*0.5)/(h*0.5))**2.2
            px[x,y]=int(px[x,y]*taper*max(0,vy))
    # dry-brush gaps
    for i in range(180):
        x=rng.randrange(w); y=rng.randrange(h); r=rng.randint(1,4)
        md.ellipse((x-r,y-r,x+r,y+r),fill=0)
    mask=mask.filter(ImageFilter.GaussianBlur(0.45))
    out=Image.new('RGBA',(w,h),(0,0,0,0)); op=out.load(); mp=mask.load()
    for y in range(h):
        for x in range(w):
            a=mp[x,y]
            if a<=2: continue
            core=min(1.0,a/210.0)
            r=int(126+(255-126)*core); g=int(82+(220-82)*core); b=int(26+(135-26)*core)
            op[x,y]=(r,g,b,a)
    out.save(OUT/'vfx'/name)

gold_stroke()
# arc: 120-degree crescent built by masking a ring
arc=Image.new('RGBA',(512,512),(0,0,0,0)); ad=ImageDraw.Draw(arc)
for k in range(30):
    pts=[]
    for i in range(80):
        t=i/79.0
        ang=math.radians(205 + 130*t)
        rr=210 + rng.uniform(-3,3) + math.sin(t*math.pi*5+k)*1.5
        pts.append((256+math.cos(ang)*rr, 256+math.sin(ang)*rr))
    ad.line(pts, fill=(216,162,74,220), width=2 if k%3 else 3, joint='curve')
# taper by using an arc alpha mask
m=Image.new('L',(512,512),0); md=ImageDraw.Draw(m)
for k in range(30):
    pts=[]
    for i in range(80):
        t=i/79.0; ang=math.radians(205+130*t); rr=210+rng.uniform(-2,2)
        pts.append((256+math.cos(ang)*rr,256+math.sin(ang)*rr))
    md.line(pts,fill=255,width=5,joint='curve')
# cut the ends with black wedges
md.polygon([(0,0),(0,512),(70,512),(20,0)],fill=0)
md.polygon([(512,0),(512,512),(442,512),(492,0)],fill=0)
arc.putalpha(m)
arc.save(OUT/'vfx'/'gold_arc.png')
# particle
part=Image.new('RGBA',(64,64),(0,0,0,0)); pd=part.load()
for y in range(64):
    for x in range(64):
        dx=(x-32)/32; dy=(y-32)/32; dist=math.sqrt(dx*dx+dy*dy)
        if dist<1:
            a=int(255*(1-smoothstep(0.1,1.0,dist))**2)
            pd[x,y]=(255,220,140,a)
part.save(OUT/'vfx'/'gold_particle.png')

# ---------------------------------------------------------------------------
# 6) ink splat, paper shard, crack
# ---------------------------------------------------------------------------
splat=Image.new('RGBA',(512,512),(0,0,0,0)); sd=ImageDraw.Draw(splat)
for i in range(42):
    a=rng.uniform(0,2*math.pi); r=rng.uniform(0,190)**0.7
    x=256+math.cos(a)*r; y=256+math.sin(a)*r
    rr=rng.uniform(4,42)*(1-r/240)
    sd.ellipse((x-rr,y-rr,x+rr,y+rr), fill=(12,12,12,rng.randint(180,255)))
# central blob
sd.ellipse((150,150,362,362),fill=(12,12,12,255))
splat=splat.filter(ImageFilter.GaussianBlur(0.4))
splat.save(OUT/'vfx'/'ink_splat.png')

shard=Image.new('RGBA',(96,96),(0,0,0,0)); shd=ImageDraw.Draw(shard)
pts=[(10,78),(30,18),(82,10),(70,64),(38,88)]
shd.polygon(pts,fill=(236,226,208,255))
shd.line(pts+[pts[0]],fill=(24,22,20,255),width=4)
shard.save(OUT/'vfx'/'paper_shard.png')

# crack: branching jagged white fissures with black edge; vertical composition
C=Image.new('RGBA',(512,1024),(0,0,0,0)); cd=ImageDraw.Draw(C)
def branch(x,y,ang,length,depth):
    if depth<=0: return
    pts=[(x,y)]
    for i in range(8):
        x += math.cos(ang)*length/8 + rng.uniform(-8,8)
        y += math.sin(ang)*length/8 + rng.uniform(-8,8)
        pts.append((x,y))
    cd.line(pts,fill=(12,10,8,230),width=max(2,7-depth))
    cd.line(pts,fill=(248,240,224,255),width=max(1,4-depth))
    if depth>1:
        branch(pts[-1][0],pts[-1][1],ang+rng.uniform(0.45,0.95),length*0.62,depth-1)
        branch(pts[-1][0],pts[-1][1],ang-rng.uniform(0.45,0.95),length*0.62,depth-1)
branch(256,512,-math.pi/2,260,4)
branch(256,512,math.pi/2,260,4)
# scattered small cracks
for i in range(16):
    x=rng.randrange(40,472); y=rng.randrange(80,944)
    branch(x,y,rng.uniform(0,6.28),rng.randint(40,110),2)
C.save(OUT/'vfx'/'paper_crack.png')

# ---------------------------------------------------------------------------
# 7) UI: paper card, red seal, ink bar
# ---------------------------------------------------------------------------
card=Image.new('RGBA',(128,128),(0,0,0,0)); cd=ImageDraw.Draw(card)
cd.rounded_rectangle((2,2,125,125),radius=8,fill=(243,235,221,245),outline=(30,26,22,255),width=3)
# rough ink edge
for i in range(26):
    x=rng.randrange(8,120); y=rng.choice([2,125])
    cd.line([(x,y),(x+rng.randint(-4,4),y+rng.randint(-2,2))],fill=(30,26,22,255),width=2)
card.save(OUT/'ui'/'paper_card.png')

seal=Image.new('RGBA',(128,128),(0,0,0,0)); sd=ImageDraw.Draw(seal)
sd.rounded_rectangle((4,4,124,124),radius=4,fill=(176,45,38,235))
# rough white cut mark / abstract 斩-like stroke, no text
sd.line([(28,28),(88,44),(54,58),(96,96)],fill=(245,236,220,255),width=10,joint='curve')
sd.line([(72,26),(72,102)],fill=(245,236,220,255),width=8)
seal.save(OUT/'ui'/'seal_red.png')

bar=Image.new('RGBA',(128,512),(0,0,0,0)); bd=ImageDraw.Draw(bar)
bd.rounded_rectangle((18,8,110,504),radius=30,fill=(18,17,15,235),outline=(216,162,74,220),width=5)
for i in range(9):
    y=rng.randrange(40,470); bd.line([(26,y),(102,y+rng.randint(-3,3))],fill=(40,38,34,255),width=3)
bar.save(OUT/'ui'/'ink_bar.png')

# manual bitmap Chinese (no AI glyphs): Songti title / seal / hint
from PIL import ImageFont
FONT='/System/Library/Fonts/Supplemental/Songti.ttc'
def text_png(name, text, size, color, canvas, font_path=FONT):
    im=Image.new('RGBA',canvas,(0,0,0,0)); d=ImageDraw.Draw(im)
    f=ImageFont.truetype(font_path,size,index=0)
    box=d.textbbox((0,0),text,font=f); tw=box[2]-box[0]; th=box[3]-box[1]
    x=(canvas[0]-tw)//2-box[0]; y=(canvas[1]-th)//2-box[1]
    d.text((x,y),text,font=f,fill=color)
    im.save(OUT/'ui'/name)
text_png('title.png','一刀两断',112,(16,16,16,255),(700,190))
text_png('seal_text.png','完美',70,(245,236,220,255),(160,160))
text_png('hint.png','画线 · 突进 · 斩',30,(30,26,22,190),(520,70))

# manifest
manifest={"assets":[]}
def add(id,path,size,pivot,tags,source='generated-clean'):
    manifest['assets'].append({"id":id,"path":path,"type":"sprite","size":list(size),"pivot":pivot,"tags":tags,"source":source})
for n in hero_names: add(n,f'themes/ink/hero/{n}',(640,720),[0.5,0.0],['hero','ink','gold-rim'])
for n in ['enemy_body','enemy_core','enemy_half_l','enemy_half_r']: add(n,f'themes/ink/enemy/{n}',Image.open(OUT/'enemy'/f'{n}.png').size,[0.5,0.0],['enemy','ink'])
add('bg_far','themes/ink/background/bg_far',(750,1334),[0.5,0.5],['background','no-gold'])
add('bg_mid','themes/ink/background/bg_mid',(750,1334),[0.5,0.5],['background','no-gold'])
add('bg_near','themes/ink/background/bg_near',(750,1334),[0.5,0.5],['background','no-gold'])
for n in ['gold_stroke','gold_arc','gold_particle']: add(n,f'themes/ink/vfx/{n}',Image.open(OUT/'vfx'/f'{n}.png').size,[0.5,0.5],['vfx','gold'])
for n in ['ink_splat','paper_shard','paper_crack']: add(n,f'themes/ink/vfx/{n}',Image.open(OUT/'vfx'/f'{n}.png').size,[0.5,0.5],['vfx','ink'])
for n in ['paper_card','seal_red','ink_bar','title','seal_text','hint']: add(n,f'themes/ink/ui/{n}',Image.open(OUT/'ui'/f'{n}.png').size,[0.5,0.5],['ui'])
(ROOT/'assets/resources/spike/manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print('done', len(manifest['assets']), 'assets')
