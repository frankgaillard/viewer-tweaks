// Compare from the earliest study: "No earlier studies" with a question;
// Cancel leaves the viewer alone, Yes compares with the later study. With
// no later study either, a plain message. Made-up studies only.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:500}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(path.join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
await p.setContent('<html><body style="margin:0;background:#000"><div id="wrap" style="display:flex;height:400px"></div></body></html>');
await p.evaluate(()=>{
  const id=(u)=>({studyInstanceId:u,dataSource:'P'}),isM=(a,b)=>!!a&&!!b&&a.studyInstanceId===b.studyInstanceId;
  const st=(u,dt,desc)=>({studyId:id(u),dateTime:dt,procedure:{code:'X1',description:desc}});
  const cur=st('CUR','2026-01-01T10:00:00','MRI Head Skull Base or Orbit');cur.series=[{uuid:'s',dispName:'T2'},{uuid:'s2',dispName:'T2 cor'}];window.__sent=[];
  const A=st('A','2025-10-01T10:00:00','');A.procedure={code:'X2',detail:{meaning:'MRI Shoulder Right'}};
  const hist=[cur,st('F','2026-06-01T10:00:00','MRI Brain'),A,st('E','2021-01-01T10:00:00','MRI Knee Left')];window.__hist=hist;
  window.__step={generated:false,name:'Step 1'};window.__opened=[];let tiles=[];
  const SC={currentStudy:cur,currentStudyId:cur.studyId,sameViewComparisons:[],getStudy:(x)=>hist.find(h=>isM(h.studyId,x))};
  const draw=(list)=>{const w=document.getElementById('wrap');w.innerHTML='';tiles=list.map((s,i)=>{const f=document.createElement('div');f.id='FrameView'+i+'_IV_Tile0';f.style.cssText='position:relative;flex:1;border:1px solid #333';
    f.innerHTML='<div class="TLRegion_TO_IV" style="position:absolute;top:0;left:0;color:#fff">x</div><div class="vp" style="position:absolute;inset:0"></div>';w.appendChild(f);const vp=f.querySelector('.vp');
    const d={imgInfo:{studyId:s.studyId},seriesKey:i===0?'s':'p'+i};f.__d=d;return{getTileView:()=>({getTileViewportDiv:()=>vp}),getTileModel:()=>({getImageData:()=>d})}})};
  class MVM{notifyContainer(m){if(m.operation!==10)return;window.__sent.push([m.seriesId,m.description]);
    if(window.__step.generated){window.__step={generated:false,name:'Step 1'};SC.sameViewComparisons=[];draw([cur]);return}
    const pri=m.studyIds.slice(1,4).map(x=>hist.find(h=>isM(h.studyId,x)));window.__opened.push(pri.map(x=>x.studyId.studyInstanceId).join(''));
    SC.sameViewComparisons=pri;window.__step={generated:true,name:'Compare T2'};draw([cur,...pri])}
    getFrameVMKeys(){return tiles.map((t,i)=>i)}getFrameViewModel(k){return{getTileViewModelArray:()=>[tiles[k]]}}}
  const inst=new MVM();MVM.getInstance=()=>inst;
  window.vendor={app:{viewer:{MainViewModel:MVM,ExtOperation:{SameSeriesComparisons:10},LayoutLocalText:{G3087:'Compare'},LayoutHelper:{viewerReady:true},
    LayoutManager:{instance:{layoutModel:{getStep:()=>window.__step}}},StudyIdentifier:{isMatching:isM},StudyContext:SC,StudyService:{patientHistoryMap:{p:hist}}}}};
  draw([cur]);
  window.__go=()=>inst.notifyContainer({operation:10,studyId:cur.studyId,studyIds:hist.map(h=>h.studyId),seriesId:'s',description:'T2'});
});
await p.addScriptTag({content:src});await p.waitForTimeout(1600);
const fails=[];
const dlg=()=>p.evaluate(()=>{const a=document.getElementById('vt-ask');const t=document.getElementById('vt-toast');return {ask:a?a.innerText.replace(/\n+/g,' | '):null,toast:t&&t.classList.contains('vt-open')?t.textContent:null,opened:window.__opened.slice(),bars:[...document.querySelectorAll('.vt-cb-age')].map(x=>x.textContent)}});
await p.evaluate(()=>window.__go());await p.waitForTimeout(300);
let d=await dlg();console.log('asked',JSON.stringify(d));
if(d.ask!=='No earlier studies to compare with. | Compare with later studies? | Cancel | Yes'||d.opened.length)fails.push('question: '+JSON.stringify(d));
await p.click('#vt-ask button:not(.vt-yes)');await p.waitForTimeout(300);d=await dlg();console.log('cancel',JSON.stringify(d));
if(d.ask!==null||d.opened.length)fails.push('cancel: '+JSON.stringify(d));
await p.evaluate(()=>window.__go());await p.waitForTimeout(300);await p.keyboard.press('Escape');await p.waitForTimeout(200);d=await dlg();if(d.ask!==null||d.opened.length)fails.push('escape: '+JSON.stringify(d));
await p.evaluate(()=>window.__go());await p.waitForTimeout(300);await p.click('#vt-ask .vt-yes');await p.waitForTimeout(1500);d=await dlg();console.log('yes',JSON.stringify(d));
if(d.ask!==null||JSON.stringify(d.opened)!=='["F"]'||!d.bars.some(x=>/after/.test(x)))fails.push('yes: '+JSON.stringify(d));
// closing it: the next comparison asks again (later studies not kept)
await p.evaluate(()=>window.__go());await p.waitForTimeout(800);await p.evaluate(()=>window.__go());await p.waitForTimeout(300);
d=await dlg();console.log('after close',JSON.stringify(d));if(!d.ask||d.opened.length!==1)fails.push('later kept after close: '+JSON.stringify(d));
// a second question replaces the first; Enter answers once
await p.evaluate(()=>window.__go());await p.waitForTimeout(200);
d=await p.evaluate(()=>document.querySelectorAll('#vt-ask').length);if(d!==1)fails.push('two questions: '+d);
const keys=await p.evaluate(()=>{let n=0;const h=()=>n++;document.addEventListener('keydown',h,true);document.getElementById('wrap').dispatchEvent(new KeyboardEvent('keydown',{key:'a',bubbles:true}));document.removeEventListener('keydown',h,true);return n});if(keys)fails.push('key reached the page');
await p.keyboard.press('Enter');await p.waitForTimeout(1200);d=await dlg();console.log('enter',JSON.stringify(d));
if(d.ask!==null||JSON.stringify(d.opened)!=='["F","F"]')fails.push('enter: '+JSON.stringify(d));
await p.evaluate(()=>window.__go());await p.waitForTimeout(800);
// no later study either: a plain message
await p.evaluate(()=>{window.__hist.splice(1,1);window.__step={generated:false,name:'Step 1'};window.vendor.app.viewer.StudyContext.sameViewComparisons=[];});
await p.evaluate(()=>{document.getElementById('wrap').innerHTML='';});await p.waitForTimeout(300);
await p.evaluate(()=>window.__go());await p.waitForTimeout(300);d=await dlg();console.log('none',JSON.stringify(d));
if(d.ask!==null||d.toast!=='No other studies to compare with.')fails.push('none: '+JSON.stringify(d));
console.log(fails.length?'FAIL':'PASS',fails,'errors',errs);await b.close();if(fails.length||errs.length)process.exitCode=1;})();
