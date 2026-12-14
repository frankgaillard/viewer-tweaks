// Downloads ask the server for no image text (no page or image numbers);
// Save to PACS, print, text overlays on and the script off are left alone.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()!=='log')errs.push(m.text())});
await p.goto('file://'+__dirname+'/mock.html');
await p.addScriptTag({content:fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8')});
await p.evaluate(()=>{const V=window.vendor.app.viewer;V.ExportType={JPEG:0,PNG:1,PDF:4,MPEG:5,AVI:6,DirectPrint:7,Save:8};window.__n=0;
  V.ImageExporter=class{buildImageJson(img,tvm,vt,ep,r,all,pg,n){window.__n++;if(img==='null')return null;return {filtering:{textoverlays:true,page:pg,pageSize:n,leftMargin:4},fusionOverlay:{filtering:{textoverlays:true,page:pg,pageSize:n}}}}};});
await p.waitForTimeout(1000);
const run=(ep,img)=>p.evaluate(([ep,img])=>new window.vendor.app.viewer.ImageExporter().buildImageJson(img||{},{},null,ep,null,null,3,50),[ep,img]);
const off=(o)=>!!o&&o.filtering.textoverlays===false&&!('page' in o.filtering)&&!('pageSize' in o.filtering)&&o.fusionOverlay.filtering.textoverlays===false&&!('page' in o.fusionOverlay.filtering)&&o.filtering.leftMargin===4;
const kept=(o)=>!!o&&o.filtering.textoverlays===true&&o.filtering.page===3&&o.filtering.pageSize===50;
for(const t of [0,1,4,5,6]){const o=await run({expType:t,showTextOverlays:false});if(!off(o))errs.push('download type '+t+' still asks for text '+JSON.stringify(o));}
let o=await run({expType:1});if(!off(o))errs.push('download with no overlay flag still asks for text');
o=await run({expType:8,showTextOverlays:false});if(!kept(o))errs.push('Save to PACS changed');
o=await run({expType:7,showTextOverlays:false});if(!kept(o))errs.push('direct print changed');
o=await run({expType:4,showTextOverlays:false,isPrint:true});if(!kept(o))errs.push('print changed');
o=await run({expType:1,showTextOverlays:true});if(!kept(o))errs.push('overlays on changed');
o=await run(undefined);if(!kept(o))errs.push('no export settings changed');
o=await run({expType:1},'null');if(o!==null)errs.push('a null request not passed through');
// Wrapped once only: one call of the viewer's own per call, however many ticks.
const n=await p.evaluate(()=>{const a=window.__n;new window.vendor.app.viewer.ImageExporter().buildImageJson({},{},null,{expType:1});return window.__n-a});if(n!==1)errs.push('wrapped more than once: '+n);
await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(400);
o=await run({expType:1,showTextOverlays:false});if(!kept(o))errs.push('script off changed '+JSON.stringify(o));
await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(400);
o=await run({expType:1,showTextOverlays:false});if(!off(o))errs.push('back on: text still asked for');
console.log(errs.length?'FAIL\n'+errs.join('\n'):'ok');await b.close();process.exit(errs.length?1:0)})();
