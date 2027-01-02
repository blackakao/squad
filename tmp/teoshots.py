import subprocess,os,sys,time,shutil
from pathlib import Path
root=Path('tmp/teo').resolve()
for p in Path('assets/world3d').iterdir():
 if p.suffix in ['.js','.html','.css']:shutil.copy(p,root/p)
shutil.copytree('assets/vendor/three',root/'assets/vendor/three',dirs_exist_ok=True)
(root/'dev.html').write_text("""<!doctype html><style>body{margin:0}iframe{display:block;border:0;width:100%;height:100vh}</style><iframe></iframe><script>(async()=>{await fetch('/api/mode');const frame=document.querySelector('iframe');frame.worldData={developer:true,...await (await fetch('/data/regions.json')).json()};frame.src='assets/world3d/index.html'})()</script>""")
with (root/'assets/world3d/map.js').open('a',encoding='utf8') as f:f.write("""
window.capture=(x,y,d,t,i)=>{
 $('country').value='TEO';$('country').dispatchEvent(new Event('change'));$('legend').open=false;
 document.querySelector('#tools input').checked=true;
 for(const el of $('layerList').querySelectorAll('input'))el.checked=['terrain','forest'].includes(el.value)||([1,3].includes(i)&&['pins','names'].includes(el.value))||([1,7].includes(i)&&el.value==='roads');
 syncLayers();
 for(const el of document.querySelectorAll('header,#tools,#status,footer,nav,#legend,#properties'))el.style.display=i===1?'':'none';
 controls.target.set(x+389-850,8,y+165-449);view.position.copy(controls.target).add(new T.Vector3(0,d*Math.cos(t),d*Math.sin(t)));controls.update();invalidate();
};
""")
server=subprocess.Popen([sys.executable,'server.py'],cwd=root,env=dict(os.environ,PORT='18793'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(4)
chrome=subprocess.Popen([r'C:\Program Files\Google\Chrome\Application\chrome.exe','--headless=new','--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-first-run','--no-default-browser-check','--remote-debugging-port=19873','--user-data-dir='+str(root/'profilefinal'),'--window-size=1500,1100','http://127.0.0.1:18793/dev.html'],stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL)
try:
 time.sleep(5)
 subprocess.run(['node','tmp/teoshots.mjs'],check=True,timeout=180)
finally:
 chrome.terminate();server.terminate()

