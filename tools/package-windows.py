from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib, json, os, shutil, subprocess, sys, urllib.request

project=Path(__file__).resolve().parent.parent
cache=Path(os.environ.get('MYHROME_BUILD_CACHE',str(project.parent/'downloads')))
output=Path(os.environ.get('MYHROME_OUTPUT',str(project.parent/'out')))
output.mkdir(parents=True,exist_ok=True)
package=json.loads((project/'desktop/package.json').read_text())
electron=package['devDependencies']['electron']
cache.mkdir(parents=True,exist_ok=True)
def obtain(url,name):
    destination=cache/name
    if not destination.exists():
        print(f'Downloading {name}', flush=True)
        partial=destination.with_suffix(destination.suffix+'.part')
        try:
            with urllib.request.urlopen(url,timeout=60) as response,partial.open('wb') as stream:shutil.copyfileobj(response,stream,1024*1024)
            partial.replace(destination)
        finally:
            partial.unlink(missing_ok=True)
    return destination

runtime=obtain(f'https://github.com/electron/electron/releases/download/v{electron}/electron-v{electron}-win32-x64.zip',f'electron-{electron}-win-x64.zip')
# FFmpeg: BtbN LGPL shared build (release branch), verified against the checksums.sha256 published with it.
# The 'latest' asset is rebuilt daily, so it is verified per download instead of pinned.
ffbase='https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/'
ffname=os.environ.get('MYHROME_FFMPEG_ASSET','ffmpeg-n8.1-latest-win64-lgpl-shared-8.1.zip')
encoder=cache/'ffmpeg-win.zip'
if not encoder.exists() or os.environ.get('MYHROME_REFRESH_FFMPEG'):
    ffsums=urllib.request.urlopen(ffbase+'checksums.sha256',timeout=60).read().decode()
    ffexpected=next(l.split()[0] for l in ffsums.splitlines() if l.strip().endswith(' '+ffname))
    print('Downloading FFmpeg', flush=True)
    with urllib.request.urlopen(ffbase+ffname,timeout=60) as response: ffdata=response.read()
    if hashlib.sha256(ffdata).hexdigest()!=ffexpected.lower():raise RuntimeError('FFmpeg archive checksum mismatch')
    encoder.write_bytes(ffdata)
# yt-dlp changes often (sites change), so the newest release is bundled and verified against its published SHA2-256SUMS.
# Myhrome updates its own copy at runtime (yt-dlp -U), so an older bundled file is fine too.
ytdlp=cache/'yt-dlp.exe'
if not ytdlp.exists() or os.environ.get('MYHROME_REFRESH_YTDLP'):
    sums=urllib.request.urlopen('https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS',timeout=60).read().decode()
    expected=next(l.split()[0] for l in sums.splitlines() if l.strip().endswith(' yt-dlp.exe'))
    print('Downloading yt-dlp', flush=True)
    with urllib.request.urlopen('https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe',timeout=60) as response: data=response.read()
    if hashlib.sha256(data).hexdigest()!=expected.lower():raise RuntimeError('yt-dlp.exe checksum mismatch')
    ytdlp.write_bytes(data)
vendor_checks=json.loads((project/'desktop/node_modules/electron/checksums.json').read_text())
expected=vendor_checks[f'electron-v{electron}-win32-x64.zip']
if hashlib.sha256(runtime.read_bytes()).hexdigest()!=expected:
    raise RuntimeError('Electron archive checksum mismatch; remove the cached archive and retry.')
pins_path=project/'tools/build-inputs.json'
if pins_path.exists():
    pins=json.loads(pins_path.read_text())
    if pins.get('ffmpeg-win.zip') and hashlib.sha256(encoder.read_bytes()).hexdigest()!=pins['ffmpeg-win.zip']:
        raise RuntimeError('The upstream FFmpeg asset changed. Use the FFmpeg runtime supplied with this release, or explicitly update the pinned dependency and source archives.')
folder=output/f'Myhrome_{package["version"]}_Windows_x64'
folder.mkdir(exist_ok=True)
print('Extracting Electron', flush=True)
with ZipFile(runtime) as archive:archive.extractall(folder)
exe=folder/'Myhrome.exe'
if (folder/'electron.exe').exists():(folder/'electron.exe').replace(exe)
appfolder=folder/'resources/app'
appfolder.mkdir(parents=True,exist_ok=True)
for name in ['src','assets']:
    shutil.copytree(project/'desktop'/name,appfolder/name,dirs_exist_ok=True,ignore=shutil.ignore_patterns('*.baseline.*','lists'))
for name in ['package.json','package-lock.json']:shutil.copy2(project/'desktop'/name,appfolder/name)
subprocess.run(['npm' if os.name!='nt' else 'npm.cmd','ci','--omit=dev','--ignore-scripts','--no-audit','--no-fund'],cwd=appfolder,check=True,timeout=180)
binary=folder/'resources/bin';binary.mkdir(parents=True,exist_ok=True)
licensefolder=folder/'Licenses';licensefolder.mkdir(exist_ok=True)
with ZipFile(encoder) as archive:
    for name in archive.namelist():
        if '/bin/' in name and (name.endswith('.dll') or name.endswith('/ffmpeg.exe') or name.endswith('/ffprobe.exe')):
            (binary/Path(name).name).write_bytes(archive.read(name))
        if name.endswith('/LICENSE.txt'):(licensefolder/'FFmpeg-LGPL-3.0.txt').write_bytes(archive.read(name))
shutil.copy2(ytdlp,binary/'yt-dlp.exe')
subprocess.run(['node',str(project/'tools/brand-windows.cjs'),str(exe),str(project/'assets/Myhrome.ico')],check=True,timeout=120)
for name in ['LICENSES.chromium.html','LICENSE']:
    if (folder/name).exists():shutil.copy2(folder/name,licensefolder/('Electron-'+name))
for name in ['LICENSE','THIRD_PARTY.md','README.md']:
    if (project/name).exists():shutil.copy2(project/name,folder/name)
if (project/'LICENSES').is_dir():shutil.copytree(project/'LICENSES',folder/'LICENSES',dirs_exist_ok=True)
(folder/'URUCHOM_MYHROME.txt').write_text('Rozpakuj cały folder. Uruchom Myhrome.exe.\nZachowaj podfolder resources oraz pliki DLL obok programu.\nWersja testowa '+package['version']+' dla Windows 10/11 x64.\n',encoding='utf-8')
subprocess.run(['node',str(project/'tools/package-asar.cjs'),str(folder)],check=True,timeout=120)
records={path.name:hashlib.sha256(path.read_bytes()).hexdigest() for path in [runtime,encoder,ytdlp]}
(folder/'BUILD_INPUT_SHA256.json').write_text(json.dumps(records,indent=2))
# Preserve all vendor runtime files, including Chromium licenses and locales.
archive=output/f'Myhrome_{package["version"]}_Windows_x64.zip'
print('Compressing Windows package', flush=True)
with ZipFile(archive,'w',ZIP_DEFLATED,compresslevel=6) as zip:
    for path in sorted(folder.rglob('*')):
        if path.is_file():zip.write(path,path.relative_to(output))
print(archive,archive.stat().st_size)
