"""Projected GLB water area in square world units."""
import struct,json
import numpy as np

def areas(raw):
    size=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+size])
    def values(i):
        acc=doc['accessors'][i]
        view=doc['bufferViews'][acc['bufferView']]
        offset=28+size+view.get('byteOffset',0)+acc.get('byteOffset',0)
        dtype={5126:'<f4',5123:'<u2',5125:'<u4'}[acc['componentType']]
        return np.frombuffer(raw,dtype,acc['count']*(3 if acc['type']=='VEC3' else 1),offset)
    result={}
    for node in doc['nodes']:
        if not node['name'].startswith(('Water_','River_')):continue
        total=0
        for p in doc['meshes'][node['mesh']]['primitives']:
            pts=values(p['attributes']['POSITION']).reshape(-1,3)[:,[0,2]].astype(float)
            a,b,c=pts[values(p['indices']).reshape(-1,3)].transpose(1,0,2)
            total+=abs((b-a)[:,0]*(c-a)[:,1]-(b-a)[:,1]*(c-a)[:,0]).sum()/2
        result[node['name'][6:]]=total
    return result
