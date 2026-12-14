// Downloads carry no image text: the corner text is left out of the
// export's annotation layer, and the server is asked for none (no page or
// image numbers);
// Save to PACS, print, text overlays on and the script off are left alone.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()!=='log')errs.push(m.text())});
await p.goto('file://'+__dirname+'/mock.html');
await p.addScriptTag({content:fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8')});
await p.evaluate(()=>{const V=window.vendor.app.viewer;V.ExportType={JPEG:0,PNG:1,PDF:4,MPEG:5,AVI:6,DirectPrint:7,Save:8};window.__n=0;
  V.ImageExporter=class{buildImageJson(img,tvm,vt,ep,r,all,pg,n){window.__n++;if(img==='null')return null;return {filtering:{textoverlays:true,page:pg,pageSize:n,leftMargin:4},fusionOverlay:{filtering:{textoverlays:true,page:pg,pageSize:n}}}}};
  class Base{createAnnotationGsps(t,ep,img,txt){txt.push('measure')}}
  V.GSPSExporter=class extends Base{createTextoverlayGsps(t,vt,ep,img,txt){txt.push('Page 3 of 50');return 'drawn'}build(ep){const txt=[];const r=this.createTextoverlayGsps({},null,ep,{},txt);this.createAnnotationGsps({},ep,{},txt);return {txt,r}}};});
await p.waitForTimeout(1000);
const run=(ep,img)=>p.evaluate(([ep,img])=>new window.vendor.app.viewer.ImageExporter().buildImageJson(img||{},{},null,ep,null,null,3,50),[ep,img]);
const layer=(ep)=>p.evaluate((ep)=>new window.vendor.app.viewer.GSPSExporter().build(ep),ep);
const lOff=(o)=>o.txt.join()==='measure'&&o.r===undefined,lKept=(o)=>o.txt.join()==='Page 3 of 50,measure'&&o.r==='drawn';
const off=(o)=>!!o&&o.filtering.textoverlays===false&&!('page' in o.filtering)&&!('pageSize' in o.filtering)&&o.fusionOverlay.filtering.textoverlays===false&&!('page' in o.fusionOverlay.filtering)&&o.filtering.leftMargin===4;
const kept=(o)=>!!o&&o.filtering.textoverlays===true&&o.filtering.page===3&&o.filtering.pageSize===50;
for(const t of [0,1,4,5,6]){const l=await layer({expType:t,showTextOverlays:false});if(!lOff(l))errs.push('download type '+t+' still has layer text '+JSON.stringify(l));const o=await run({expType:t,showTextOverlays:false});if(!off(o))errs.push('download type '+t+' still asks for text '+JSON.stringify(o));}
let o=await run({expType:1});if(!off(o))errs.push('download with no overlay flag still asks for text');
for(const [ep,w] of [[{expType:1},1],[{expType:8,showTextOverlays:false},0],[{expType:7,showTextOverlays:false},0],[{expType:4,showTextOverlays:false,isPrint:true},0],[{expType:1,showTextOverlays:true},0],[undefined,0]]){const l=await layer(ep);if(w?!lOff(l):!lKept(l))errs.push('layer text wrong for '+JSON.stringify(ep)+': '+JSON.stringify(l));}
o=await run({expType:8,showTextOverlays:false});if(!kept(o))errs.push('Save to PACS changed');
o=await run({expType:7,showTextOverlays:false});if(!kept(o))errs.push('direct print changed');
o=await run({expType:4,showTextOverlays:false,isPrint:true});if(!kept(o))errs.push('print changed');
o=await run({expType:1,showTextOverlays:true});if(!kept(o))errs.push('overlays on changed');
o=await run(undefined);if(!kept(o))errs.push('no export settings changed');
o=await run({expType:1},'null');if(o!==null)errs.push('a null request not passed through');
// Wrapped once only: one call of the viewer's own per call, however many ticks.
const n=await p.evaluate(()=>{const a=window.__n;new window.vendor.app.viewer.ImageExporter().buildImageJson({},{},null,{expType:1});return window.__n-a});if(n!==1)errs.push('wrapped more than once: '+n);
const ln=await p.evaluate(()=>{const V=window.vendor.app.viewer;let n=0;const c=V.GSPSExporter.prototype.createTextoverlayGsps;const P=V.GSPSExporter.prototype;const inner=Object.getPrototypeOf(P);inner.__probe=1;
  const e=new V.GSPSExporter();const before=e.build({expType:8}).txt.length;return {before,own:Object.prototype.hasOwnProperty.call(P,'__vtTxtLayer')}});if(ln.before!==2||!ln.own)errs.push('layer hook state '+JSON.stringify(ln));
await p.evaluate(()=>{const V=window.vendor.app.viewer;const Old=V.GSPSExporter;V.GSPSExporter=class extends Old{createTextoverlayGsps(t,vt,ep,img,txt){txt.push('Page 3 of 50');return 'drawn'}};V.ImageExporter=class extends V.ImageExporter{}});await p.waitForTimeout(800);
const sub=await p.evaluate(()=>{const V=window.vendor.app.viewer;const P=V.GSPSExporter.prototype;return {layer:Object.prototype.hasOwnProperty.call(P,'__vtTxtLayer'),img:Object.prototype.hasOwnProperty.call(V.ImageExporter.prototype,'__vtTxtImg'),txt:new V.GSPSExporter().build({expType:1}).txt.join()}});
if(!sub.layer||!sub.img||sub.txt!=='measure')errs.push('a subclass of a patched class was not patched '+JSON.stringify(sub));
await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(400);
o=await run({expType:1,showTextOverlays:false});if(!kept(o))errs.push('script off changed '+JSON.stringify(o));if(!lKept(await layer({expType:1,showTextOverlays:false})))errs.push('script off: layer text dropped');
await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(400);
o=await run({expType:1,showTextOverlays:false});if(!off(o))errs.push('back on: text still asked for');if(!lOff(await layer({expType:1,showTextOverlays:false})))errs.push('back on: layer text kept');
console.log(errs.length?'FAIL\n'+errs.join('\n'):'ok');await b.close();process.exit(errs.length?1:0)})();
