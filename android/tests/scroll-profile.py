"""Repeatable Android UI scroll benchmark. No production data or network sites.
Page rAF measures JS animation delivery, NOT physical display FPS.
Perfetto frame timeline measures compositor/app frame timing separately.
"""
import json, math, os, pathlib, re, shlex, statistics, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
from xml.etree import ElementTree

OUT=pathlib.Path("scroll-profile-evidence");OUT.mkdir(exist_ok=True)
APK=pathlib.Path(sys.argv[1])
MY="io.myhrome.browser"; CHROME="com.android.chrome"; PORT=18991
reports={};lock=threading.Lock()
PAGE=r'''<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Scroll benchmark</title>
<style>body{margin:0;background:#f3f5f7;color:#18202a;font:16px sans-serif}main{max-width:760px;margin:auto;padding:12px}article{background:white;border-radius:12px;margin:12px 0;padding:16px;box-shadow:0 2px 6px #0001}img{width:100%;height:130px;object-fit:cover}a{color:#235899}h2{font-size:20px}p{line-height:1.55}.links{display:none}</style>
<main><h1>Scroll QA</h1><p id="scenario"></p><div id="feed"></div><div class="links" id="links"></div></main>
<script>
const q=new URLSearchParams(location.search),id=q.get('id'),dynamic=q.get('case')!=='static',rootStress=q.get('case')==='root-change';
const post=(event,extra={})=>fetch('/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,event,...extra}),keepalive:true}).catch(()=>{});
document.getElementById('scenario').textContent=dynamic?'Dynamic feed':'Static article';
let count=0;function add(n){const f=document.createDocumentFragment();for(let i=0;i<n;i++){const a=document.createElement('article');a.innerHTML='<img width="720" height="130" src="/picture.svg"><h2>Article '+(++count)+'</h2><p>Repeatable text, picture and layout for comparing browser rendering on an identical Android emulator.</p><a href="/news/'+count+'">Read more</a>';f.append(a);}document.querySelector('#feed').append(f);}
add(160);
const f=document.createDocumentFragment();for(let i=0;i<10000;i++){const a=document.createElement('a');a.href='/link/'+i;a.textContent='Link '+i;f.append(a);}document.querySelector('#links').append(f);
let active=false,last=0,frames=[],moves=0,startY=0,lastY=0,lastMutation=0,mutations=0,finished=false,start=0;
function tick(t){if(!active)return;if(last)frames.push(t-last);last=t;requestAnimationFrame(tick);}
function begin(){if(active||finished)return;active=true;start=performance.now();window.dispatchEvent(new Event('myhrome-qa-start'));startY=scrollY;lastY=scrollY;requestAnimationFrame(tick);post('start');}
function stop(){if(!active)return;active=false;finished=true;window.dispatchEvent(new Event('myhrome-qa-stop'));const profile={};for(const a of document.documentElement.attributes)if(a.name.startsWith('data-scroll-profile-'))try{profile[a.name.slice(20)]=JSON.parse(a.value);}catch{}post('metrics',{frames,moves,distance:lastY-startY,mutations,elapsed:performance.now()-start,viewport:[innerWidth,innerHeight],ua:navigator.userAgent,profile});}
addEventListener('touchstart',begin,{passive:true});addEventListener('pointerdown',begin,{passive:true});
addEventListener('scroll',()=>{if(!active)return;moves++;lastY=scrollY;const now=performance.now();if(dynamic&&now-lastMutation>=400){lastMutation=now;mutations++;add(1);if(rootStress)document.querySelector('main').className='scroll-state-'+mutations;const im=document.createElement('img');im.width=1;im.height=1;im.src='/picture.svg?v='+mutations;im.style.display='none';document.querySelector('#links').append(im);}}, {passive:true});
addEventListener('load',()=>setTimeout(()=>post('ready',{height:document.documentElement.scrollHeight,viewport:[innerWidth,innerHeight],ua:navigator.userAgent}),1300),{once:true});
setInterval(()=>{if(active&&performance.now()-start>=9000)stop();},200);
</script>'''
SVG=b'<svg xmlns="http://www.w3.org/2000/svg" width="720" height="130"><defs><linearGradient id="g"><stop stop-color="#28578a"/><stop offset="1" stop-color="#7ac4c6"/></linearGradient></defs><rect width="720" height="130" fill="url(#g)"/><circle cx="550" cy="50" r="44" fill="#ffffff" opacity=".3"/></svg>'
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_GET(self):
        path=urlparse(self.path).path
        if path=="/picture.svg": data,typ=SVG,"image/svg+xml"
        elif path=="/test":data,typ=PAGE.encode(),"text/html; charset=utf-8"
        else:self.send_response(404);self.end_headers();return
        self.send_response(200);self.send_header("Content-Type",typ);self.send_header("Content-Length",str(len(data)));self.end_headers();self.wfile.write(data)
    def do_POST(self):
        if self.path!="/report":self.send_error(404);return
        try:
            d=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            with lock:reports[(d["id"],d["event"])]=d
            self.send_response(204);self.end_headers()
        except Exception:self.send_error(400)
server=ThreadingHTTPServer(("0.0.0.0",PORT),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
def adb(*a,timeout=60):return subprocess.check_output(["adb",*map(str,a)],timeout=timeout)
def shell(*a,timeout=60):return adb("shell",*a,timeout=timeout).decode(errors="replace")
def poll(key,timeout):
    until=time.monotonic()+timeout
    while time.monotonic()<until:
        with lock:
            if key in reports:return reports[key]
        time.sleep(.25)
    raise RuntimeError(f"No page beacon: {key}")
def screenshot(name):(OUT/(name+".png")).write_bytes(adb("exec-out","screencap","-p"))
def launch(pkg,url):
    shell("am","start","-a","android.intent.action.VIEW","-d",shlex.quote(url),"-p",pkg)
def dismiss_chrome():
    # Only first-run opt-out/continue controls; never log into an account.
    keys=["use without an account","continue without an account","continue without signing in","no thanks","not now","got it","don't turn on","accept & continue","continue","skip"]
    try:
        shell("uiautomator","dump","/sdcard/scroll-ui.xml",timeout=12)
        root=ElementTree.fromstring(shell("cat","/sdcard/scroll-ui.xml"))
        for key in keys:
            for n in root.iter("node"):
                texts=[n.get(k,"").strip().lower() for k in ("text","content-desc")]
                if key in texts:
                    a=list(map(int,re.findall(r"\d+",n.get("bounds",""))))
                    if len(a)==4:shell("input","tap",(a[0]+a[2])//2,(a[1]+a[3])//2);return True
    except Exception:pass
    return False
def ready(pkg,run,url):
    launch(pkg,url)
    end=time.monotonic()+100
    relaunch=time.monotonic()+15
    while time.monotonic()<end:
        with lock:
            if (run,"ready") in reports:return reports[(run,"ready")]
        if pkg==CHROME:
            clicked=dismiss_chrome()
            if not clicked and time.monotonic()>=relaunch:
                launch(pkg,url);relaunch=time.monotonic()+15
        time.sleep(1)
    screenshot(run+"-not-ready")
    raise RuntimeError("Browser did not load benchmark page: "+pkg)
def percentile(values,p):
    v=sorted(values)
    return v[min(len(v)-1,math.ceil(p*len(v))-1)]
def stats(v):
    return {"count":len(v),"median_ms":round(statistics.median(v),2),"p95_ms":round(percentile(v,.95),2),"p99_ms":round(percentile(v,.99),2),"over_25ms_pct":round(100*sum(x>25 for x in v)/len(v),2),"over_50ms_pct":round(100*sum(x>50 for x in v)/len(v),2),"max_ms":round(max(v),2)}
def trace_start(run):
    cfg='buffers { size_kb: 32768 fill_policy: RING_BUFFER } data_sources { config { name: "android.surfaceflinger.frametimeline" } } duration_ms: 12500'
    p=OUT/(run+".config");p.write_text(cfg)
    adb("push",p,"/data/local/tmp/scroll-trace.cfg")
    shell("rm","-f","/data/misc/perfetto-traces/scroll.trace")
    return subprocess.Popen(["adb","shell","perfetto","--txt","-c","/data/local/tmp/scroll-trace.cfg","-o","/data/misc/perfetto-traces/scroll.trace"],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
def trace_finish(proc,run,pkg):
    raw=proc.communicate(timeout=30)[0].decode(errors="replace")
    (OUT/(run+"-perfetto.log")).write_text(raw)
    if proc.returncode:return {"unavailable":"perfetto recording failed"}
    trace=OUT/(run+".pftrace")
    try:
        adb("pull","/data/misc/perfetto-traces/scroll.trace",trace)
        from perfetto.trace_processor import TraceProcessor
        with TraceProcessor(trace=str(trace)) as tp:
            sql="""SELECT p.name AS process, a.layer_name AS layer, count(*) AS frames,
                   sum(CASE WHEN a.jank_type IS NOT NULL AND a.jank_type NOT IN ('None','') THEN 1 ELSE 0 END) AS jank
                   FROM actual_frame_timeline_slice a JOIN process p ON a.upid=p.upid
                   WHERE a.dur>0 AND a.surface_frame_token>0 AND (p.name='"""+pkg+"""' OR p.name LIKE '"""+pkg+""":%')
                   GROUP BY p.name,a.layer_name ORDER BY frames DESC"""
            return {"layers":[dict(process=r.process,layer=r.layer,frames=r.frames,jank=r.jank) for r in tp.query(sql)]}
    except Exception as e:return {"unavailable":str(e)}
def run_one(pkg,label,case,rep,w,h):
    run=f"{label}-{case}-{rep}"
    url=f"http://127.0.0.1:{PORT}/test?id={run}&case={case}&qa={label}"
    info=ready(pkg,run,url);time.sleep(2);screenshot(run+"-before")
    shell("dumpsys","gfxinfo",pkg,"reset")
    time.sleep(.8)
    for i in range(10):
        shell("input","swipe",int(w*.48),int(h*.76),int(w*.48),int(h*.29),440)
        time.sleep(.25)
    d=poll((run,"metrics"),25)
    result={"browser":label,"case":case,"repeat":rep,"page":info,"moves":d["moves"],"distance_css_px":d["distance"],"mutations":d["mutations"],"elapsed_ms":d["elapsed"]}
    if d["moves"]<10 or d["distance"]<500 or len(d["frames"])<20 or case!="static" and d["mutations"]<3:raise AssertionError(f"Invalid scroll sample: {run}: {d}")
    result["page_raf"]=stats(d["frames"])
    (OUT/(run+"-page.json")).write_text(json.dumps(d,indent=2))
    result['profile']=d.get('profile',{});assert result['profile'], 'No module profiling data'
    (OUT/(run+"-gfxinfo.txt")).write_text(shell("dumpsys","gfxinfo",pkg,"framestats"))
    screenshot(run+"-after")
    print("BENCHMARK",json.dumps(result,ensure_ascii=False),flush=True)
    return result
results=[]
try:
    adb("reverse",f"tcp:{PORT}",f"tcp:{PORT}")
    shell("input","keyevent","KEYCODE_WAKEUP");shell("wm","dismiss-keyguard")
    screen=shell("wm","size");w,h=map(int,re.findall(r"(\d+)x(\d+)",screen)[-1])
    print("DEVICE",shell("getprop","ro.build.fingerprint"),screen,flush=True)
    (OUT/"device.txt").write_text(screen+shell("dumpsys","display")+shell("getprop","ro.build.fingerprint"))
    adb("install",APK/"profile.apk",timeout=180)
    subprocess.run(["adb","shell","pm","grant",MY,"android.permission.POST_NOTIFICATIONS"],capture_output=True)
    for case,repeats in [("dynamic",3),("root-change",2)]:
        for rep in range(1,repeats+1):
            for label in (["normal","cleanup-off"] if rep%2 else ["cleanup-off","normal"]):
                try:
                    results.append(run_one(MY,label,case,rep,w,h))
                finally:(OUT/"results.json").write_text(json.dumps(results,indent=2))
    summary={}
    for label in ["normal","cleanup-off"]:
        for case in ["dynamic","root-change"]:
            group=[r for r in results if r["browser"]==label and r["case"]==case]
            key=label+" "+case
            summary[key]={k:round(statistics.median(r["page_raf"][k] for r in group),2) for k in ["median_ms","p95_ms","p99_ms","over_25ms_pct","over_50ms_pct"]}
            module_totals={}
            for r in group:
                for bundle,data in r["profile"].items():
                    for name,v in data.items():
                        module_totals.setdefault(name,[]).append(v)
            summary[key]["modules"]={name:{"median_total_ms":round(statistics.median(x["total"] for x in vals),2),"max_ms":round(max(x["max"] for x in vals),2),"calls":sum(x["calls"] for x in vals),"over50":sum(x["over50"] for x in vals)} for name,vals in module_totals.items()}
    (OUT/"summary.json").write_text(json.dumps(summary,indent=2))
    print("SUMMARY",json.dumps(summary),flush=True)
finally:
    try:(OUT/"logcat.txt").write_bytes(adb("logcat","-d",timeout=30))
    except Exception:pass
    server.shutdown()
