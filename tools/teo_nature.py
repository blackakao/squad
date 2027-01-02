"""Generate unnamed selection areas without replacing water or edited names."""
from tools.teo_relief import BASINS, SPINES, WOODS, canyon


def features(grid):
    cells = [(x, y, grid['terrain'][y][x]) for y, row in enumerate(grid['land'])
             for x, land in enumerate(row) if land == 'D']
    def emit(key, kind, terrain, path, radius, spans=None):
        points = [[round(x+389, 2), y+165] for x,y,*_ in path]
        a,b = points[len(points)//2]
        pool = spans or [(x,y) for x,y,t in cells if t in terrain]
        u,v = min(pool, key=lambda p:(p[0]-a)**2+(p[1]-b)**2)
        center = [u+.5,v+.5]
        proxy = dict(shape='line' if len(path)>1 else 'oval', points=points, radius=radius)
        if spans:
            runs = []
            for x,y in spans:
                if runs and runs[-1][0]==y and runs[-1][2]==x:
                    runs[-1][2]+=1
                else:
                    runs.append([y,x,x+1])
            proxy = dict(shape='cells',points=[center],radius=0,spans=runs)
        return dict(id=key,kind=kind,name='',sourceLabel='',countries=['TEO'],region='Tepetlan',
                    description='',center=center,label=center,visible=False,minZoom=2,priority=40,
                    ref='teo_relief/'+key,proxy=proxy)

    for key,path in zip(['ridges:13','ridges:14','TEO:south','TEO:west'],SPINES.values()):
        yield emit(key,'산맥','M',path,7)
    yield emit('valley:1','협곡','V',[(canyon(y),y) for y in range(104,191,3)],5)
    yield emit('high:0','고원','H',[(909,145)],[44,51])
    for i,(x,y,w,h) in enumerate(BASINS,1):
        yield emit('TEO:basin:'+str(i),'분지','P',[(x,y)],[w,h])
    for i,(x,y,w,h) in enumerate(WOODS[:2],6):
        yield emit('forest:'+str(i),'숲','F',[(x,y)],[w,h])
    # Stable legacy IDs; spans follow the new terrain, not the old seed cell.
    for t,kind,groups in [
        ('F','숲',{'1236:317':(867,198),'1239:308':(865,138),'1298:353':(927,160)}),
        ('P','평야',{'1214:291':(892,131),'1284:384':(905,193)}),
        ('D','사막',{'1224:273':(895,92)})]:
        parts = {k:[] for k in groups}
        for x,y,k in cells:
            if k==t:
                nearest=min(groups,key=lambda i:(x-389-groups[i][0])**2+(y-165-groups[i][1])**2)
                parts[nearest].append((x,y))
        for key,part in parts.items():
            yield emit('grid:'+t+':'+key,kind,t,[groups[key]],0,part)
