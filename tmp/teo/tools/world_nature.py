"""Local relief fields shared by the Blender exporter and navigation baker."""
from collections import defaultdict
from math import sin, cos, hypot, floor

WET = {'RIVER', 'LAKE', 'POLLUTED_LAKE','OASIS'}


def smooth(t):
    t = min(1, max(0, t))
    return t*t*(3-2*t)


def curve(path):
    # Catmull-Rom in plan; linear interpolation of authored elevations prevents overshoot.
    for i,(a,b) in enumerate(zip(path,path[1:])):
        p,q = path[max(i-1,0)],path[min(i+2,len(path)-1)]
        for j in range(5):
            t=j/5
            xy=[u+.5*t*((v-r)+t*((2*r-5*u+4*v-s)+t*(3*(u-v)+s-r)))
                for r,u,v,s in zip(p[:2],a,b,q)]
            yield (*xy, a[2]+t*(b[2]-a[2]) if len(a)>2 else 0)
    yield (*path[-1][:2],path[-1][2] if len(path[-1])>2 else 0)


class Nature:
    def __init__(self,cfg):
        self.scale=cfg.get('riverScale')
        self.features={f['id']:f for f in cfg['features']}
        north=cfg.get('northDesert',{})
        self.wall=cfg['borders'][north['wallIndex']] if north else []
        self.oasis_radius=north.get('oasisRadius',0)
        self.oases=[f['area'][:2] for f in self.features.values() if f['type']=='OASIS']
        self.lands={f['land'] for f in self.features.values() if f['type']!='GROUNDWATER'}
        self.index=defaultdict(list)
        for f in self.features.values():
            if 'path' in f:
                line=list(curve(f['path']))
                widths=[f['width']]*len(line)
                if self.scale and f['type']=='RIVER':
                    lo,hi=self.scale['classes'][f['class']]
                    assert lo-1e-5<=f['width']/self.scale['halfWidth']<=hi+1e-5
                    profile=self.scale['profile']
                    for i in range(len(line)):
                        t=i*(len(profile)-1)/(len(line)-1)
                        j=min(int(t),len(profile)-2)
                        widths[i]*=profile[j]+(t-j)*(profile[j+1]-profile[j])
                for i,((x,y,h),(a,b,z)) in enumerate(zip(line,line[1:])):
                    r=f['width']+12
                    self.put(f,min(x,a)-r,min(y,b)-r,max(x,a)+r,max(y,b)+r,
                             (x,y,h,a-x,b-y,z-h,1/((a-x)**2+(b-y)**2),widths[i],widths[i+1]))
            else:
                for area in f.get('clusters',[f.get('area')]):
                    if not area:continue
                    x,y,a,b=area
                    self.put(f,x-a-10,y-b-10,x+a+10,y+b+10,area)

    def put(self,f,x,y,a,b,shape):
        for i in range(floor(x/12),floor(a/12)+1):
            for j in range(floor(y/12),floor(b/12)+1):
                self.index[f['land'],i,j].append((f,shape))

    def fields(self,land,x,y):
        nearest={}
        for f,s in self.index.get((land,floor(x/12),floor(y/12)),()):
            if len(s)==9:
                u,v,z,dx,dy,dz,k,w,end=s
                t=max(0,min(1,((x-u)*dx+(y-v)*dy)*k))
                d=hypot(x-u-t*dx,y-v-t*dy)-(w+t*(end-w))
                h=z+t*dz
            else:
                u,v,a,b=s
                h=f.get('level',0)
                wobble=sin(.43*x+.27*y)*.11+cos(.51*y-.23*x)*.09
                if f['type']=='POLLUTED_LAKE':wobble*=1.65
                d=(hypot((x-u)/a,(y-v)/b)-1+wobble)*min(a,b)
            if d<11 and (f['id'] not in nearest or d<nearest[f['id']][0]):
                nearest[f['id']]=(d,h,f)
        return nearest.values()

    def north(self,x,y):
        for (u,v),(a,b) in zip(self.wall,self.wall[1:]):
            if u<=x<=a:
                return y<v+(x-u)*(b-v)/(a-u)
        return False

    def desert(self,x,y,z):
        if not self.north(x,y):return None
        if any(hypot(x-u,y-v)<self.oasis_radius for u,v in self.oases):
            return 'palm','G'
        channel=abs(x-487-4*sin(y*.23))
        if channel<1.8:return 'mesa','V'
        if z>18:return 'mesa','M'
        grain=sin(x*.154+y*.07)+.68*cos(y*.29-x*.058)+.36*sin(.38*x-.3*y)
        if grain>.59:return 'redrock','J'
        if grain<-.72:return ('steppe' if grain<-1.35 else 'drygrass'),'P'
        return ('dune' if sin(.34*x+.46*y+cos(x*.14))>0 else 'ochre'),'I'

    def vertex(self,land,x,y,z):
        wet=None
        for d,h,f in self.fields(land,x,y):
            kind=f['type']
            if kind in WET:
                if wet is None or d<wet[0]:wet=(d,h,f)
            elif kind=='MOUNTAIN_RANGE':
                z+=h*smooth(-d/f['width'])*(1+.09*cos(x*.53+y*.7))
            elif kind=='MOUNTAIN':
                z+=f['height']*max(0,-d/min(f['area'][2:]))**1.35
            elif kind in ('DRY_RIVERBED','DRY_LAKEBED','SWAMP'):
                z=max(.55,z-f['depth']*smooth((2-d)/5))
            elif kind=='BEACH':
                z+=(1.35+.24*sin(x*.36)-z)*smooth((3-d)/7)
        if land=='Main' and self.north(x,y):
            # Keep dunes away from the rampart and the pre-existing northern lake.
            if 55<y<82 and not (530<x<560 and 65<y<85) and 424<x<580:
                channel=abs(x-487-4*sin(y*.23))
                z+=.38*sin(.34*x+.46*y+cos(x*.14))-1.8*smooth(1-channel/3.5)
        if not wet:return z,None
        d,h,f=wet
        # Make the bed and both banks from one signed distance. Across a triangle
        # the zero contour of level minus ground is the exact waterline.
        bank=min(2.2,max(-f['depth'],d*.56))
        reach=6+min(2,f.get('width',1))
        if 'supply' in f:
            reach=4.0
            if f.get('crater'):bank+=.88*smooth(d/.9)*smooth((3-d)/1.5)
            if d>=reach:return z,None
        blend=smooth((reach-d)/(reach-1.8))
        z=max(.08,z+(h+bank-z)*blend)
        # The outer blend can fall below lake level on a downhill bank.
        # Do not flood that unrelated lower ground.
        if 'supply' in f and d>1.45:return z,None
        return z,(f['id'],h) if d<4.5 else None

    def cover(self,land,x,y):
        matches=[]
        for d,h,f in self.fields(land,x,y):
            if d<0:matches.append((d,f))
        if not matches:return None
        # Water surfaces are rasterized separately; their footprint wins over banks.
        return min(matches,key=lambda p:(p[1]['type'] not in WET,p[0]))[1]

    def pigment(self,land,x,y,z,base):
        if land=='Main' and self.north(x,y) and base!='river':
            return self.desert(x,y,z)[0]
        f=self.cover(land,x,y)
        if not f:
            if land=='NureaEast' and z<5 and 329<y<379:
                return 'field' if sin(.31*x+.16*y)+cos(.37*y)>.85 else 'meadow'
            for d,h,near in self.fields(land,x,y):
                if 0<=d<4+sin(x*.57+y*.26):
                    if 'supply' in near:
                        if near.get('crater'):return 'basalt' if d<1.6 else base
                        if land in ('ShuSouth','Neutral','LilmNorth','LilmWest') and d<2.4:
                            return 'field' if sin(x*.8+y*.23)>0 else 'meadow'
                        if land=='Main' and d<1.35 and z<13:return 'meadow'
                        return base
                    if near['rule']=='R' and near['land']=='South':return 'meadow'
                    if near['rule']=='U':return 'reeds' if d<2 else 'forest'
                    if near['rule']=='L' and near['region']!='IMP':return 'meadow'
                    if near['rule']=='A':return 'meadow'
            return base
        key=f['rule']
        if key=='F' and f['region']=='NUR':return 'forest'
        if key=='F':return 'sprout' if sin(x*.21)+cos(y*.34)>.8 else 'forest'
        if key=='M':
            if z<6:return 'steppe'
            if f['region']=='IRON':return 'ore' if sin(x*.41+y*.21)+cos(y*.52-x*.27)>1.32 else 'slate'
            return 'basalt' if z>10 else 'stone'
        if key=='U':return 'silt' if sin(x*.36-y*.27)+cos(y*.63+x*.19)>.35 else 'reeds'
        if key in ('Y','Z'):return 'salt' if key=='Z' else 'ash'
        if key=='A':return 'sand'
        return 'silt' if key=='Q' else 'slate'

    def refine(self, land, faces, originals, levels):
        # Shared edge midpoints keep the river corridor stitched to the coarse mesh.
        # Interpolate the pre-carving relief, never a previously excavated bed.
        for limit,pad in ((1.9,2.4),(.94,1.15),(.48,.55)):
            mids={}
            refined=[]
            for tri,color,shade in faces:
                cuts=[]
                for a,b in zip(tri,tri[1:]+tri[:1]):
                    if hypot(a[0]-b[0],a[1]-b[1])<=limit:continue
                    key=tuple(sorted((a,b)))
                    if key not in mids:
                        x,y,z=[(u+v)/2 for u,v in zip(originals[a],originals[b])]
                        mids[key]=None
                        if any(f['type'] in WET and d<pad and
                               (limit>.5 or f.get('class')=='small')
                               for d,_,f in self.fields(land,x,y)):
                            h,level=self.vertex(land,x,y,z)
                            p=x,y,h
                            originals[p]=(x,y,z)
                            levels[p]=level
                            mids[key]=p
                    if mids[key]:cuts.append((a,b,mids[key]))
                if len(cuts)==3:
                    a,b,c=tri
                    u,v,w=[cut[2] for cut in cuts]
                    parts=[(a,u,w),(u,b,v),(w,v,c),(u,v,w)]
                else:
                    parts=[tri]
                    for a,b,p in cuts:
                        part=next(t for t in parts if a in t and b in t)
                        parts.remove(part)
                        c=next(v for v in part if v!=a and v!=b)
                        parts.extend([(a,p,c),(p,b,c)])
                refined.extend((part,color,shade) for part in parts)
            faces=refined
        return faces

    def grade(self,faces,originals,levels,sites):
        """Relax newly steep banks without raising the bed or moving the coast.

        Project each triangle's gradient towards the slope limit. Fixed water
        vertices preserve the designed downstream profile; dry banks stay dry.
        """
        heights={p:p[2] for p in originals}
        constraints=[]
        for tri,_,_ in faces:
            (x,y,_),(a,b,_),(c,d,_)=tri
            det=(a-x)*(d-y)-(b-y)*(c-x)
            weights=[((b-d)/det,(c-a)/det),((d-y)/det,(x-c)/det),((y-b)/det,(a-x)/det)]
            old=[originals[p][2] for p in tri]
            slope=hypot(*(sum(k*h for k,h in zip(axis,old)) for axis in zip(*weights)))
            # Preserve unmodified slopes, including the original volcanic crags.
            limit=.92 if slope<1.111 else slope
            # Keep restored banks accessible where they meet an existing settlement.
            if slope>=1.111 and any(levels[p] for p in tri):
                cx,cy=(x+a+c)/3,(y+b+d)/3
                if any(hypot(cx-u,cy-v)<3 for u,v in sites):
                    limit=.88
            constraints.append((tri,weights,limit))
        for _ in range(48):
            changed=False
            for tri,weights,limit in constraints:
                if all(heights[p]==originals[p][2] for p in tri):continue
                gx,gy=(sum(k*heights[p] for k,p in zip(axis,tri)) for axis in zip(*weights))
                mag=hypot(gx,gy)
                if mag<=limit+.001:continue
                grad=[0 if levels[p] and p[2]<levels[p][1] else (gx*u+gy*v)/mag
                      for p,(u,v) in zip(tri,weights)]
                norm=sum(v*v for v in grad)
                if norm<.001:continue
                for p,v in zip(tri,grad):
                    if not v:continue
                    floor_z=levels[p][1]+.04 if levels[p] else .1
                    heights[p]=max(floor_z,heights[p]-v*min(1,(mag-limit)/norm))
                changed=True
            if not changed:break
        return {p:(p[0],p[1],z) for p,z in heights.items()}
