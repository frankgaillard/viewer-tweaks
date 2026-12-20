// Steady window, zoom and pan: the viewer's own pointer-lock check answers
// yes for the six drag modes while the feature is on, and is the viewer's
// own again when it is off (unticked, or everything off).
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
await p.goto('file://'+__dirname+'/mock.html');
await p.evaluate(()=>{localStorage.setItem('vt-prefs',JSON.stringify({skin:true,mpr:true,icons:true,quiet:true,on:true}));const v=window.vendor.app.viewer;
  v.UIModeType=Object.assign(v.UIModeType||{},{Normal:0,IntWL:21,IntZoom:22,IntPan:23,DMBwin:24,DMBzoom:25,DMBpan:26,Scroll:27});
  class EF{shouldUseNativePtrLock(m){return m===99;}static getInstance(){return EF.i||(EF.i=new EF());}}v.EventFilter=EF;
  document.body.classList.add('Root_IV');const t=document.createElement('div');t.id='Base0_TB_LM';t.innerHTML='<div id="Lm_ToolBar"><button id="Lm_OpenSettings" class="btn_IV">S</button></div>';document.body.prepend(t);});
await p.addScriptTag({content:src});await p.waitForTimeout(1300);
const ans=()=>p.evaluate(()=>{const F=vendor.app.viewer.EventFilter.getInstance();return [0,21,22,23,24,25,26,27,99].map(m=>F.shouldUseNativePtrLock(m)?1:0).join('')+(Object.prototype.hasOwnProperty.call(F,'shouldUseNativePtrLock')?' own':' plain');});
const want=async(label,exp)=>{const a=await ans();console.log(label,a);if(a!==exp)errs.push(label+': '+a+' want '+exp);};
await want('old prefs, so on by default','011111101 own');
await p.click('#vt-skin-more');await p.waitForTimeout(200);
const box=await p.$('#vt-prefs input[data-k="lock"]');if(!box)errs.push('no menu row');
await box.click({force:true});await p.waitForTimeout(200);await want('unticked','000000001 plain');
await box.click({force:true});await p.waitForTimeout(200);await want('ticked again','011111101 own');
await p.keyboard.press('Escape');await p.click('#vt-skin-btn');await p.waitForTimeout(200);await want('avocado off','000000001 plain');
await p.click('#vt-skin-btn');await p.waitForTimeout(200);await want('avocado on','011111101 own');
const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('vt-prefs')).lock);if(saved!==true)errs.push('lock not saved: '+saved);
// The viewer starts a new filter (a reload of its parts): the new one is set, the old one left plain.
await p.evaluate(()=>{const v=vendor.app.viewer,old=v.EventFilter.i;window.__old=old;v.EventFilter.i=new v.EventFilter();});await p.waitForTimeout(1200);
await want('new filter','011111101 own');
const oldOwn=await p.evaluate(()=>Object.prototype.hasOwnProperty.call(__old,'shouldUseNativePtrLock'));if(oldOwn)errs.push('old filter kept the answer');
// A filter whose check is its own (not shared): put back exactly as it was when switched off.
await p.evaluate(()=>{const v=vendor.app.viewer;const f=new v.EventFilter();window.__own=function(m){return m===98;};f.shouldUseNativePtrLock=window.__own;v.EventFilter.i=f;});await p.waitForTimeout(1200);
const ownOn=await p.evaluate(()=>{const F=vendor.app.viewer.EventFilter.getInstance();return [F.shouldUseNativePtrLock(24),F.shouldUseNativePtrLock(98),F.shouldUseNativePtrLock(99)].join();});if(ownOn!=='true,true,false')errs.push('own check, on: '+ownOn);
await p.click('#vt-skin-btn');await p.waitForTimeout(200);
const ownOff=await p.evaluate(()=>vendor.app.viewer.EventFilter.getInstance().shouldUseNativePtrLock===window.__own);if(!ownOff)errs.push('own check not put back');
// The viewer cannot be found during a drag: the answer still holds.
await p.click('#vt-skin-btn');await p.waitForTimeout(200);
const lost=await p.evaluate(()=>{const F=vendor.app.viewer.EventFilter.getInstance();const keep=window.vendor;window.vendor=null;try{return F.shouldUseNativePtrLock(25);}finally{window.vendor=keep;}});if(lost!==true)errs.push('viewer not found: answer '+lost);
console.log(errs.length?'FAIL\n'+errs.join('\n'):'ok');await b.close();process.exit(errs.length?1:0)})();
