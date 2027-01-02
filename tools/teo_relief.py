"""Tepetlan only. Coordinates in the original, untranslated atlas frame."""
from math import hypot, sin, cos, exp

# Breaks between massifs are the trade passes. Heights vary along each spine.
SPINES={
 'north':[(849,117,15),(874,95,24),(891,86,18),(906,74,21),(934,98,26),(948,113,17)],
 'east':[(947,105,23),(961,127,32),(971,138,29),(957,164,34),(952,181,22),(940,204,24)],
 'south':[(855,203,19),(878,211,15),(902,213,24),(924,215,30),(943,212,22)],
 'west':[(856,111,17),(846,127,22),(847,147,19),(854,165,24),(867,183,18),(863,199,21)]}
BASINS=[(903,151,22,15),(888,121,17,12),(928,175,17,14),(874,193,15,14),(930,132,12,11)]
PASSES=[(901,78,6,20),(848,143,19,6),(955,193,18,6),(895,214,6,18),(882,102,6,18)]
WOODS=[(882,175,11,10),(937,157,10,9),(867,198,9,8),(865,138,7,6)]
def oval(x,y,a):
    u,v,w,h=a
    return hypot((x-u)/w,(y-v)/h)
def spine(x,y,path):
    height=0
    for (u,v,h),(a,b,k) in zip(path,path[1:]):
        dx,dy=a-u,b-v
        t=max(0,min(1,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy)))
        d=hypot(x-u-dx*t,y-v-dy*t)
        height=max(height,(h+t*(k-h))*max(0,1-d/16)**1.35)
    return height
def canyon(y):
    return 855+5*sin(y*.18)+.13*(y-135)
def terrain(x,y):
    basin=min(oval(x,y,a) for a in BASINS)
    shelf=12.6+sin(x*.126)+cos(y*.13)+.45*sin(.41*x+.17*y)
    shelf-=4.1*max(0,min(1,(1.35-basin)*2))
    ridge=max(spine(x,y,p) for p in SPINES.values())
    gate=min(oval(x,y,a) for a in PASSES)
    ridge*=min(1,gate**2)*(.80+.09*sin(.41*x+.29*y)+.07*cos(.53*y-.17*x))
    coast=max(0,min(1,(x-825)/28,(990-x)/32,(y-59)/29,(231-y)/26))
    z=2+(shelf-2)*coast+ridge
    if 95<y<199:
        z-=min(1,(y-95)/12,(199-y)/14)*max(0,1-abs(x-canyon(y))/6)*min(18,z-3)
    # Eastern landing at the existing international harbour.
    z+=min(1,max(0,(x-939)/16))*(1-min(1,abs(y-198)/10))*(2-z)
    z+=(2.9-z)*max(0,min(1,(10-hypot(x-955,y-198))/6))
    return max(.6,z)
def shape(p,nature):
    x,y,z=p
    d=min((d for d,_,_ in nature.fields('Tepetlan',x,y)),default=11)
    t=max(0,min(1,(d-1.8)/9))
    return (x,y,z+(terrain(x,y)-z)*t*t*(3-2*t))
def biome(x,y,z):
    if 100<y<191 and abs(x-canyon(y))<5:return 'mesa','V'
    if z>15:return ('slate' if z>28 else 'stone'),'M'
    if y<111:return ('dune' if sin(x*.25+y*.3)>0 else 'ochre'),'D'
    if min(oval(x,y,a) for a in WOODS)<1:return 'forest','F'
    if min(oval(x,y,a) for a in BASINS)<1 or z<8.5:
        return ('field' if sin(x*.31)*cos(y*.4)>.38 else 'meadow'),'P'
    return ('steppe' if z>13 else 'plain'),'H'


def relax(faces,graded,fixed,nature):
    # Constrain the dry flanks; keep raw escarpments along the crests and gorge.
    values={p:shape(v,nature)[2] if p not in fixed else v[2] for p,v in graded.items()}
    edges=[]
    for tri,_,_ in faces:
        for a,b in zip(tri,tri[1:]+tri[:1]):
            if a>b:continue
            x,y,_=a
            rugged=abs(x-canyon(y))<4 and 110<y<182 or max(values[a],values[b])>21
            edges.append((a,b,hypot(x-b[0],y-b[1])*(1.45 if rugged else .76)))
    for _ in range(14):
        for a,b,limit in edges:
            if values[a]<values[b]:a,b=b,a
            excess=values[a]-values[b]-limit
            if excess<=0:continue
            if a not in fixed:values[a]-=excess*(1 if b in fixed else .5)
            if b not in fixed:values[b]+=excess*(1 if a in fixed else .5)
    return {p:(p[0],p[1],z) for p,z in values.items()}
