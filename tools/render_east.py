"""Rasterize the eastern atlas inset from Blender's flat GLB (Pillow, NumPy)."""
import json
import struct
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
BOX = (565, 155, 837, 315)
SCALE = 6


def project(x, y):
    return (x-BOX[0])*SCALE, (y-BOX[1])*SCALE


def render(raw, box=BOX, scale=SCALE, frame=(1000,528)):
    size = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20+size])
    def array(index):
        acc = doc['accessors'][index]
        view = doc['bufferViews'][acc['bufferView']]
        offset = 28+size+view.get('byteOffset', 0)+acc.get('byteOffset', 0)
        cols = {'SCALAR':1, 'VEC3':3, 'VEC4':4}[acc['type']]
        dtype = {5126:'<f4', 5123:'<u2', 5125:'<u4'}[acc['componentType']]
        return np.frombuffer(raw, dtype, acc['count']*cols, offset).reshape(-1, cols)

    image = Image.new('RGB', ((box[2]-box[0])*scale,(box[3]-box[1])*scale), '#07496b')
    draw = ImageDraw.Draw(image)
    for prefix in ('Shore_', 'Land_', 'Water_', 'River_', 'Border_', 'Detail_Wetland', 'Detail_Forest', 'SacredTree_'):
        for node in doc['nodes']:
            if 'mesh' not in node:continue
            mesh=doc['meshes'][node['mesh']]
            if not mesh['name'].startswith(prefix):
                continue
            for part in mesh['primitives']:
                attrs = part['attributes']
                xyz = array(attrs['POSITION'])
                faces = array(part['indices']).reshape(-1,3)
                if 'translation' in node:
                    xyz=xyz+node['translation']
                xy = (xyz[:,[0,2]]+[frame[0]/2-box[0],frame[1]/2-box[1]])*scale
                if prefix in ('Detail_Forest','SacredTree_','Detail_Wetland'):
                    xy[:,1] -= xyz[:,1]*scale*.28
                    faces=faces[np.argsort(xyz[faces,1].mean(axis=1))]
                keep = ((xy > -30) & (xy < np.array(image.size)+30)).all(axis=1)
                faces = faces[keep[faces].any(axis=1)]
                normal = array(attrs['NORMAL'])[faces[:,0]]
                light = np.clip(.83+normal@[-.42,.15,-.38],.48,1.35)
                color = array(attrs['COLOR_0'])[faces[:,0],:3]
                rgb = np.clip(255*color**(1/2.2)*light[:,None],0,255).astype('uint8')
                for tri, tint in zip(xy[faces].tolist(),rgb.tolist()):
                    draw.polygon(list(map(tuple,tri)),tuple(tint))
    # Soft shallows around the polygonal foam, fading to the deep atlas blue.
    pixels = np.array(image)
    ocean = (pixels == [7,73,107]).all(axis=2)
    coast = Image.fromarray((~ocean).astype('uint8')*255)
    glow = np.asarray(coast.filter(ImageFilter.GaussianBlur(30)))/255
    y,x = np.indices(ocean.shape)
    swell = 3*np.sin(x*.021+y*.017)+2*np.cos(x*.044-y*.032)
    for i,(deep,shallow) in enumerate([(3,5),(49,61),(78,73)]):
        pixels[:,:,i][ocean] = np.clip(deep+shallow*glow+swell,0,255)[ocean]
    return Image.fromarray(pixels)


def update():
    if 'offsets' in json.loads((ROOT/'assets/world3d/terrain.json').read_bytes()):
        raise SystemExit('Expanded frame: use python -m tools.render_ocean')
    path = ROOT/'assets/worldmap.png'
    atlas = Image.open(path).convert('RGB')
    image = render((ROOT/'assets/world3d/world.glb').read_bytes())
    mask = Image.new('L',image.size)
    pen = ImageDraw.Draw(mask)
    # Trace the illustrated border rather than replacing adjacent countries.
    for polygon in [
        [(589,176),(604,174),(616,177),(638,183),(662,181),(684,190),
         (715,257),(681,296),(645,306),(588,303),(578,248),(589,202)],
        [(684,204),(758,195),(822,200),(832,249),(795,298),(741,305),(679,272)]]:
        pen.polygon([project(*p) for p in polygon],255)
    draw = ImageDraw.Draw(image)
    for x,y,label in [(631,222,'쥬신'),(767,258,'슈련')]:
        draw.text(project(x,y),label,font=ImageFont.truetype('malgunbd.ttf',66),
                  anchor='mm',fill='#1c2430',stroke_width=7,stroke_fill='#fff1ce')
    # Composite at original resolution; do not resample the rest of the atlas.
    left,top,right,bottom = [round(v*atlas.size[i%2]/(1000,528)[i%2]) for i,v in enumerate(BOX)]
    size = right-left,bottom-top
    patch = image.resize(size,Image.Resampling.LANCZOS)
    boundary = mask.resize(size)
    # Blend open water over a wider band, keeping coastline pixels crisp.
    base = np.asarray(atlas.crop((left,top,right,bottom)))
    water = (base[:,:,0]<22) & (base[:,:,2]>base[:,:,1]) & (np.asarray(patch)[:,:,0]<20)
    fade = np.minimum(np.asarray(boundary),np.asarray(boundary.filter(ImageFilter.GaussianBlur(10))))
    alpha = np.where(water,np.maximum(0,fade.astype(float)*2-255),np.asarray(boundary))
    atlas.paste(patch,(left,top),Image.fromarray(alpha.astype('uint8')))
    atlas.save(path)


if __name__ == '__main__':
    update()
