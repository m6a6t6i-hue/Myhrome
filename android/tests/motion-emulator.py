"""Exercise the actual Android app; save raw screenshots for manual review."""
import io, time, subprocess, threading, pathlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from PIL import Image

OUT=pathlib.Path("motion-evidence");OUT.mkdir(exist_ok=True)
PKG="io.myhrome.browser"
class Page(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/favicon"):
            self.send_response(404);self.end_headers();return
        color="#b02040" if self.path.startswith("/a") else "#2070b0"
        body=f'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>{self.path}</title><style>html,body{{margin:0;height:100%;background:{color};overflow:hidden}} h1{{color:white;text-align:center;margin:15vh 0;font:32px sans-serif}}</style><h1>{self.path}</h1>'.encode()
        self.send_response(200);self.send_header("Content-Type","text/html");self.send_header("Content-Length",str(len(body)));self.end_headers();self.wfile.write(body)
server=ThreadingHTTPServer(("0.0.0.0",18991),Page)
threading.Thread(target=server.serve_forever,daemon=True).start()
def adb(*args,timeout=40):
    return subprocess.check_output(["adb",*map(str,args)],timeout=timeout)
def launch(path=None):
    cmd=["shell","am","start","-n",PKG+"/.MainActivity"]
    if path:cmd+=["-a","android.intent.action.VIEW","-d","http://127.0.0.1:18991/"+path]
    adb(*cmd)
def shot(name):
    raw=adb("exec-out","screencap","-p")
    (OUT/(name+".png")).write_bytes(raw)
    im=Image.open(io.BytesIO(raw)).convert("RGB")
    w,h=im.size
    points=[im.getpixel((int(w*x),int(h*y))) for x in (.25,.75) for y in (.45,.7)]
    a=sum(r>g+50 and r>b+40 for r,g,b in points)
    b=sum(b>r+55 and g>r+30 for r,g,b in points)
    return ("a" if a>=3 else "b" if b>=3 else "?"),w,h
def wait_for(target,tag,limit):
    start=time.monotonic();i=0
    while time.monotonic()-start<limit:
        color,w,h=shot(f"{tag}-{i:03d}");i+=1
        if color==target:
            print(f"{tag}: {target} visible after {time.monotonic()-start:.2f}s",flush=True)
            return w,h
        time.sleep(.10)
    raise AssertionError(f"{tag}: target {target} was not visible within {limit}s")
def swipe(direction,w,h):
    left,right=int(w*.23),int(w*.77)
    x1,x2=(left,right) if direction=="right" else (right,left)
    adb("shell","input","swipe",x1,int(h*.55),x2,int(h*.55),260)
try:
    apk=next(pathlib.Path("android/app/build/outputs/apk/debug").glob("*.apk"))
    adb("install","-r",apk,timeout=100)
    adb("shell","pm","grant",PKG,"android.permission.POST_NOTIFICATIONS")
    adb("reverse","tcp:18991","tcp:18991")
    launch("a");w,h=wait_for("a","first-page",60)
    time.sleep(2);launch("b");wait_for("b","second-page",30);time.sleep(2)
    for i,(direction,target) in enumerate([("right","a"),("left","b"),("right","a"),("left","b")]):
        swipe(direction,w,h);wait_for(target,f"warm-{i}",2.5)
        for j in range(3):
            color,_,_=shot(f"warm-{i}-settled-{j}")
            if color!=target:raise AssertionError(f"warm switch regressed to {color}, expected {target}")
            time.sleep(.10)
    time.sleep(2);adb("shell","am","force-stop",PKG);launch();wait_for("b","restart",60)
    swipe("right",w,h);wait_for("a","restored-neighbour",20)
finally:
    try:(OUT/"logcat.txt").write_bytes(adb("logcat","-d",timeout=30))
    except Exception:pass
    server.shutdown()
