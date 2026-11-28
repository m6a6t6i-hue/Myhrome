'use strict';
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const root=path.resolve(__dirname,'..'),folder=path.resolve(process.argv[2]),asar=await import(path.join(root,'desktop/node_modules/@electron/asar/lib/asar.js'));
 const app=path.join(folder,'resources/app'),output=path.join(folder,'resources/app.asar');
 // Worker stays outside ASAR; it has its own bundled dependencies and no UI.
 require(path.join(root,'desktop/node_modules/esbuild')).buildSync({entryPoints:[path.join(root,'desktop/src/filter-worker.cjs')],outfile:path.join(folder,'resources/filter-worker.cjs'),bundle:true,platform:'node',target:'node24',minify:true});
 await asar.createPackage(app,output);fs.rmSync(app,{recursive:true});console.log('Packaged application into ASAR; filter worker bundled separately');
})().catch(error=>{console.error(error);process.exitCode=1;});
