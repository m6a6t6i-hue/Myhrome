'use strict';
const fs=require('node:fs'),path=require('node:path');
(async()=>{
  const ResEdit=await import(path.resolve(__dirname,'../desktop/node_modules/resedit/dist/index.js'));
  const executable=process.argv[2],icon=process.argv[3];
  const exe=ResEdit.NtExecutable.from(fs.readFileSync(executable),{ignoreCert:true});
  const resources=ResEdit.NtExecutableResource.from(exe);
  const image=ResEdit.Data.IconFile.from(fs.readFileSync(icon));
  const groups=ResEdit.Resource.IconGroupEntry.fromEntries(resources.entries);
  const group=groups[0];
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(resources.entries,group?.id||1,group?.lang||1033,image.icons.map(item=>item.data));
  const versions=ResEdit.Resource.VersionInfo.fromEntries(resources.entries);
  if(versions[0]){const version=versions[0];version.setFileVersion(0,3,0,0,1033);version.setProductVersion(0,3,0,0,1033);version.setStringValues({lang:1033,codepage:1200},{CompanyName:'Myhrome',FileDescription:'Myhrome browser',InternalName:'Myhrome',OriginalFilename:'Myhrome.exe',ProductName:'Myhrome',FileVersion:'0.3.0.0',ProductVersion:'0.3.0.0'});version.outputToResourceEntries(resources.entries);}
  resources.outputResource(exe);fs.writeFileSync(executable,Buffer.from(exe.generate()));
  const checked=ResEdit.NtExecutableResource.from(ResEdit.NtExecutable.from(fs.readFileSync(executable)));
  if(!ResEdit.Resource.IconGroupEntry.fromEntries(checked.entries).length)throw Error('Missing application icon');
  console.log('Branded Windows executable and verified icon resources');
})().catch(error=>{console.error(error);process.exitCode=1;});
