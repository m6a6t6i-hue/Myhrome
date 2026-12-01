'use strict';
const fs=require('node:fs'),path=require('node:path');
const types=['image','video','audio','document','archive','pattern','all'];
const ext={image:'jpg jpeg png gif webp avif bmp svg ico heic heif tiff tif raw dng nef cr2 cr3 arw',video:'mp4 webm mov mkv avi m4v mpeg mpg wmv flv 3gp',audio:'mp3 wav flac m4a aac ogg opus wma aiff alac',document:'txt pdf doc docx odt rtf xls xlsx ods csv ppt pptx odp md epub json xml',archive:'zip rar 7z tar gz bz2 xz tgz'};
function patternValid(p){return typeof p==='string'&&p.trim()===p&&p.length>0&&p.length<=160&&!/[\/\\:\x00-\x1f]/.test(p);}
function folderValid(p){return typeof p==='string'&&p.length<=1024&&path.isAbsolute(p)&&!p.includes('\0')&&!p.split(/[\\/]/).includes('..');}
function clean(rows){return (Array.isArray(rows)?rows:[]).slice(0,64).filter(r=>r&&types.includes(r.type)&&folderValid(r.folder)&&(r.type!=='pattern'||patternValid(r.pattern))).map(r=>({type:r.type,pattern:r.type==='pattern'?r.pattern:'',folder:r.folder}));}
// Linear-time wildcard matching, no regex from the user. Match basename only.
function glob(p,n){p=p.toLowerCase();n=n.toLowerCase();let i=0,j=0,star=-1,mark=0;while(i<n.length){if(j<p.length&&(p[j]==='?'||p[j]===n[i])){i++;j++;}else if(p[j]==='*'){star=j++;mark=i;}else if(star>=0){j=star+1;i=++mark;}else return false;}while(p[j]==='*')j++;return j===p.length;}
function matches(r,name,mime=''){const n=String(name||'').split(/[\\/]/).pop(),m=String(mime||'').toLowerCase().split(';')[0],e=n.toLowerCase().split('.').pop();if(r.type==='pattern')return glob(r.pattern,n);if(r.type==='all')return true;if(['image','video','audio'].includes(r.type)&&m.startsWith(r.type+'/'))return true;return (ext[r.type]||'').split(' ').includes(e)&&!!e;}
function folderFor(rows,name,mime){return clean(rows).find(r=>matches(r,name,mime))?.folder||null;}
function unique(folder,name,jobs,anyExtension=false){const key=p=>path.resolve(p).toLowerCase();const ext=path.extname(name),base=path.basename(name,ext);
 const entries=fs.readdirSync(folder);const busy=[...jobs.values()].filter(j=>!['completed','interrupted','cancelled'].includes(j.status)).flatMap(j=>[j.file,j.base,j.item?.getSavePath?.()]).filter(Boolean).map(key);
 const used=new Set(entries.map(n=>n.toLowerCase())),prefixes=entries.map(n=>n.toLowerCase());for(let i=0;i<10000;i++){const stem=base+(i?' ('+i+')':'');const candidate=path.join(folder,stem+ext),prefix=key(path.join(folder,stem));if(used.has((stem+ext).toLowerCase())||busy.some(p=>p===key(candidate)||p===prefix||anyExtension&&p.startsWith(prefix+'.'))||anyExtension&&prefixes.some(n=>n===stem.toLowerCase()||n.startsWith(stem.toLowerCase()+'.')))continue;return candidate;}throw Error('No unused filename');}
function route(rows,name,mime,jobs,anyExtension=false){const folder=folderFor(rows,name,mime);if(!folder)return null;fs.mkdirSync(folder,{recursive:true});return unique(folder,path.basename(name),jobs,anyExtension);}
module.exports={types,clean,glob,matches,folderFor,route,unique};
