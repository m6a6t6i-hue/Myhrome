import pathlib,subprocess,threading,time
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import re
root=pathlib.Path("download-fixture");root.mkdir(exist_ok=True)
out=pathlib.Path("download-evidence");out.mkdir(exist_ok=True)
def run(*a,timeout=240):return subprocess.check_output(list(map(str,a)),stderr=subprocess.STDOUT,timeout=timeout)
run("ffmpeg","-v","error","-y","-f","lavfi","-i","testsrc2=size=480x270:rate=25","-f","lavfi","-i","sine=frequency=440:sample_rate=44100","-t","12","-c:v","libx264","-preset","ultrafast","-b:v","700k","-g","50","-c:a","aac","-movflags","+faststart",root/"source.mp4")
run("ffmpeg","-v","error","-y","-i",root/"source.mp4","-c","copy","-hls_time","2","-hls_playlist_type","vod","-hls_segment_filename",root/"part%02d.ts",root/"playlist.m3u8")
class Handler(BaseHTTPRequestHandler):
 def do_GET(self):
  p=self.path.split("?")[0].lstrip("/")
  if p.startswith("page-"):
   data=b'<!doctype html><title>QA download lifecycle</title><p>Local source page</p>';mime="text/html"
  else:
   f=root/("source.mp4" if re.fullmatch(r"video[1-4]\.mp4",p) else p)
   if not f.is_file() or "/" in p:self.send_error(404);return
   data=f.read_bytes();mime="video/mp4" if p.endswith(".mp4") else "application/vnd.apple.mpegurl" if p.endswith(".m3u8") else "video/mp2t"
  start,end=0,len(data)-1
  m=re.fullmatch(r"bytes=(\d+)-(\d*)",self.headers.get("Range",""))
  if m:start=int(m[1]);end=min(end,int(m[2])) if m[2] else end
  if start>end:self.send_error(416);return
  self.send_response(206 if m else 200)
  self.send_header("Content-Type",mime);self.send_header("Content-Length",str(end-start+1));self.send_header("Accept-Ranges","bytes")
  if m:self.send_header("Content-Range",f"bytes {start}-{end}/{len(data)}")
  self.end_headers()
  try:
   for i in range(start,end+1,16384):
    self.wfile.write(data[i:min(i+16384,end+1)]);self.wfile.flush()
    if not p.startswith("page-"):time.sleep(.12)
  except (BrokenPipeError,ConnectionResetError):pass
server=ThreadingHTTPServer(("0.0.0.0",18991),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
try:
 app=next(pathlib.Path("android/app/build/outputs/apk/debug").glob("*.apk"))
 test=next(pathlib.Path("android/app/build/outputs/apk/androidTest/debug").glob("*.apk"))
 run("adb","install","-r",app);run("adb","install","-r",test)
 run("adb","shell","pm","grant","io.myhrome.browser","android.permission.POST_NOTIFICATIONS")
 run("adb","reverse","tcp:18991","tcp:18991")
 raw=run("adb","shell","am","instrument","-w","io.myhrome.browser.test/io.myhrome.browser.DownloadLifecycleInstrumentation",timeout=300)
 (out/"instrumentation.txt").write_bytes(raw);print(raw.decode(errors="replace"),flush=True)
 assert b"DOWNLOAD_LIFETIME_PASS" in raw and b"DOWNLOAD_LIFETIME_FAIL" not in raw
finally:
 try:(out/"logcat.txt").write_bytes(run("adb","logcat","-d",timeout=30))
 except Exception:pass
 server.shutdown()
