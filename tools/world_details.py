"""Batched low-poly vegetation, exposed sediment and the standalone sacred tree."""
from math import cos, sin, pi, hypot
from random import Random
from mathutils import Vector


class Details:
    def __init__(self,nature,data,sample,xyz,batch,cfg):
        self.nature,self.sample,self.xyz,self.batch=nature,sample,xyz,batch
        self.rng=Random(8643)
        w,h=cfg['frame']
        self.offsets=cfg['offsets']
        self.hubs=[(r['x']*w,r['y']*h) for r in data['rows']
                   if r['type']=='hub' and r.get('x') is not None and r.get('y') is not None]
        self.tree=next(f for f in nature.features.values() if f['type']=='SACRED_TREE')

    def occupied(self,site,x,y,r):
        dx,dy=self.offsets[site]
        return any(hypot(x+dx-u,y+dy-v)<r for u,v in self.hubs)

    def clear(self,site,x,y,r):
        if hypot(x-self.tree['point'][0],y-self.tree['point'][1])<6:return False
        if self.occupied(site,x,y,r+1.6):return False
        return not any(d<r and f['rule'] in 'RLQUYZ' for d,_,f in self.nature.fields(site,x,y))

    def limb(self,out,a,b,r,s,color='bark',count=6):
        axis=(Vector(b)-Vector(a)).normalized()
        u=axis.orthogonal().normalized()
        v=axis.cross(u)
        def ring(point,radius):
            return [Vector(point)+radius*(cos(2*pi*j/count)*u+sin(2*pi*j/count)*v)
                    for j in range(count)]
        low,high=ring(a,r),ring(b,s)
        for j in range(count):
            out.face(list(map(tuple,[low[j-1],low[j],high[j],high[j-1]])),color,self.rng.uniform(.78,1.12))
        out.face(list(map(tuple,high)),color)

    def populate(self,forest,spire):
        rng=self.rng
        wetlands={}
        for f in self.nature.features.values():
            if f['type']=='SACRED_TREE' or 'supply' in f:continue
            detail=wetlands.setdefault(f['land'],self.batch())
            if 'path' in f:
                points=f['path']
                pad=f['width']+6
                x0,y0=[min(v)-pad for v in list(zip(*points))[:2]]
                x1,y1=[max(v)+pad for v in list(zip(*points))[:2]]
            else:
                areas=f['clusters'] if 'clusters' in f else [f['area']]
                x0=min(x-a-5 for x,y,a,b in areas)
                y0=min(y-b-5 for x,y,a,b in areas)
                x1=max(x+a+5 for x,y,a,b in areas)
                y1=max(y+b+5 for x,y,a,b in areas)
            for _ in range(int((x1-x0)*(y1-y0)*.13)):
                x,y=rng.uniform(x0,x1),rng.uniform(y0,y1)
                distances=[d for d,_,item in self.nature.fields(f['land'],x,y) if item is f]
                if not distances:continue
                d=distances[0]
                key=f['rule']
                if key in 'LR':
                    if not 1<d<5 or key=='R' and f['region']!='FOREST':continue
                elif d>0:continue
                z,site,slope=self.sample(x,y)
                if site!=f['land'] or slope>39:continue
                pos=self.xyz(x,y,z-.25)
                if key in 'YZ':
                    # Angular fissures follow short segments of the actual bed.
                    for j in range(3):
                        a,b=x+rng.uniform(.55,1.2),y+rng.uniform(-.65,.65)
                        h=self.sample(a,b)[0]
                        detail.face([self.xyz(x,y,z+.045),self.xyz(x,y+.13,z+.045),
                                     self.xyz(a,b,h+.045)],'fissure')
                        x,y,z=a,b,h
                    if self.occupied(site,x,y,2.1):continue
                    if rng.random()<.22:spire(detail,x,y,z-.2,.65,.8,'stone',5)
                elif key=='U':
                    if any(t<.7 and item['rule']=='Q' for t,_,item in self.nature.fields(site,x,y)):continue
                    if self.occupied(site,x,y,2.1):continue
                    if rng.random()<.22:
                        a=Vector(pos)
                        self.limb(detail,a,a+Vector((.4,0,3.1)),.31,.09,'fissure',4)
                        for sign in (-1,1):
                            self.limb(detail,a+Vector((.2,0,1.5)),a+Vector((sign,.2,2.6)),.16,.05,'fissure',4)
                    else:spire(detail,x,y,z-.2,.5,1,'reeds',4)
                elif key in 'FLRA' and self.clear(site,x,y,1):
                    if key=='F' and sin(x*.22)+cos(y*.34)<-.65:continue
                    if key=='A' and rng.random()<.85:continue
                    r=rng.uniform(1,2.1)
                    colors=['leaf','jade','pine'] if site=='NureaEast' else ['lime','sprout','leaf','sunleaf']
                    spire(forest,x,y,z-.45,r,r*2.55,rng.choice(colors),5,site)
        for land,batch in wetlands.items():batch.finish('Detail_Wetland_'+land,land)

    def sources(self,forest,spire):
        # A separate stream keeps all established tree and ruin draws stable.
        rng=Random(736)
        palms=self.batch()
        for f in self.nature.features.values():
            if 'supply' not in f or f['type']=='GROUNDWATER':continue
            site=f['land']
            if f['type']=='OASIS':
                u,v,a,b=f['area']
                for i in range(12):
                    t=i*pi/6+rng.uniform(-.12,.12)
                    x,y=u+(a+1.6)*cos(t),v+(b+1.5)*sin(t)
                    z=self.sample(x,y)[0]
                    if self.occupied(site,x,y,1.5):continue
                    if i%3:
                        spire(forest,x,y,z-.15,.68,1.1,'palm',5,site)
                        continue
                    top=Vector(self.xyz(x+.35,y,z+3.6))
                    self.limb(palms,self.xyz(x,y,z-.22),top,.24,.14,'bark',5)
                    for j in range(7):
                        angle=j*2*pi/7+t
                        along=Vector((cos(angle),sin(angle),0))
                        side=Vector((-along.y,along.x,0))*.39
                        mid=top+along*.96+Vector((0,0,.42))
                        tip=top+along*1.95-Vector((0,0,.47))
                        palms.face(list(map(tuple,[top,mid-side,tip,mid+side])),'palm' if j%2 else 'sprout')
            elif f['id']=='HOLY-R1':
                for x,y,_ in f['path'][2:-1]:
                    x,y=x-1.5,y-1
                    if self.clear(site,x,y,.7):
                        spire(forest,x,y,self.sample(x,y)[0]-.23,.8,2.4,'pine',5,site)
        palms.finish('Detail_Wetland_Oases','Main')

    def sacred(self):
        f=self.tree
        out=self.batch()
        x,y=f['point']
        ground=self.sample(x,y)[0]
        height,radius=f['height'],f['radius']
        def radial(a,r,h):
            return (r*cos(a),r*sin(a),h)
        def crown(center,w,h):
            rings=[]
            for level,factor in [(-.68,.53),(0,1),(.64,.77),(.98,.24)]:
                rings.append([tuple(Vector(center)+Vector(radial(j*pi/4+level*.3,
                    w*factor*self.rng.uniform(.86,1.13),h*level))) for j in range(8)])
            for i,color in enumerate(('jade','leaf','sprout')):
                for j in range(8):
                    a,b=rings[i],rings[i+1]
                    out.face([a[j-1],a[j],b[j],b[j-1]],color,self.rng.uniform(.8,1.18))
            out.face(rings[0][::-1],'jade')
            out.face(rings[-1],'sunleaf')
        self.limb(out,(0,0,-1),(-1,.6,10),4.2,2.8,count=10)
        self.limb(out,(-1,.6,9),(1,0,height*.81),3,1.5,count=9)
        for j in range(10):
            a=j*pi/5
            mid=radial(a,5,2.8)
            tip=radial(a+.19,self.rng.uniform(8,12),0)
            end=self.sample(x+tip[0],y-tip[1])[0]-ground
            self.limb(out,(0,0,5),mid,1.85,1.2)
            self.limb(out,mid,(*tip[:2],end-.35),1.25,.3)
            limb=radial(a,6,15+j%3)
            top=radial(a+.22,radius*.61,21+j%4*1.65)
            self.limb(out,(0,0,9+j%3),limb,1.6,1.1)
            self.limb(out,limb,top,1.2,.7)
            crown(top,radius*.41,6)
        crown((0,0,height-7),radius*.67,7)
        obj=out.finish('SacredTree_'+f['id'])
        obj['featureId']=f['id']
        obj.location=self.xyz(x,y,ground)
        return obj
