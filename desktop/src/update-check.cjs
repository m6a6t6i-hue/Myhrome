"use strict";
const RELEASE = "https://api.github.com/repos/m6a6t6i-hue/Myhrome/releases/tags/build-latest";
const PAGE = "https://myappz.kanik.dev/#pobierz";
function parts(v) {
  if (typeof v !== "string" || !/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(v)) throw Error("Invalid version");
  return v.split(".").map(Number);
}
function newer(remote, local) {
  const a = parts(remote), b = parts(local);
  for (let i=0;i<3;i++) if (a[i]!==b[i]) return a[i]>b[i];
  return false;
}
function releaseVersion(r) {
  if (!r || r.draft || !Array.isArray(r.assets)) return null;
  const version = pattern => r.assets.filter(a => a && a.state === "uploaded" && a.size > 0).map(a => pattern.exec(a.name)).find(Boolean)?.[1];
  const a=version(/^Myhrome-(\d{1,8}\.\d{1,8}\.\d{1,8})-arm64\.apk$/);
  const w=version(/^Myhrome-(\d{1,8}\.\d{1,8}\.\d{1,8})-Setup\.exe$/);
  return a && a===w ? w : null;
}
async function check(local, request=fetch) {
  const r=await request(RELEASE,{headers:{"Accept":"application/vnd.github+json","User-Agent":"Myhrome-update-check"},signal:AbortSignal.timeout(8000),redirect:"error",cache:"no-store"});
  if(!r.ok) throw Error("HTTP "+r.status);
  const version=releaseVersion(await r.json());
  return !version ? {status:"building"} : {status:newer(version,local)?"available":"current",version};
}
module.exports={check,newer,releaseVersion,PAGE};
