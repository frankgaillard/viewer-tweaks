// Compare: priors from another body region (or the other side) are left
// out, and so are later studies; while a comparison is open each view has a bar with how long before
// the current study it was; Drop on each prior (the next prior takes its
// place); the current study's bar has Copy dates and the view furthest right
// has Close all.
// Made-up studies only.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:500}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(path.join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
await p.setContent('<html><body style="margin:0;background:#000"><div id="wrap" style="display:flex;height:400px"></div></body></html>');
await p.evaluate(()=>{
  const id=(u)=>({studyInstanceId:u,dataSource:'P'}),isM=(a,b)=>!!a&&!!b&&a.studyInstanceId===b.studyInstanceId;
  const st=(u,dt,desc)=>({studyId:id(u),dateTime:dt,procedure:{code:'X1',description:desc},series:[{uuid:'z',modality:'SR'},{uuid:'m',modality:'MR'}]});
  const cur=st('CUR','2026-01-01T10:00:00','MRI Head Skull Base or Orbit');cur.series=[{uuid:'s',dispName:'T2'},{uuid:'s2',dispName:'T2 cor'}];window.__sent=[];
  const A=st('A','2025-10-01T10:00:00','');A.procedure={code:'X2',detail:{meaning:'MRI Shoulder Right'}};
  const hist=[cur,st('F','2026-06-01T10:00:00','MRI Brain'),A,st('B','2024-07-01T10:00:00','MRI Brain'),st('C','2023-07-01T10:00:00','MRI Head and Neck'),
    st('D','2022-01-01T10:00:00','MRI Skull Base'),st('E','2021-01-01T10:00:00','MRI Knee Left')];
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
const bars=()=>p.evaluate(()=>[...document.querySelectorAll('.vt-cmpbar')].map(b=>{const c=b.querySelector('.vt-cb-copy'),x=b.querySelector('.vt-cb-close');return b.querySelector('.vt-cb-age').textContent+(c.style.display==='none'?'':' [Copy]')+(x.style.display==='none'?'':' [Close all]')+(b.querySelector('.vt-cb-drop').style.display==='none'?'':' [Drop]')}));
await p.evaluate(()=>window.__go());await p.waitForTimeout(1200);
let o=await p.evaluate(()=>window.__opened);console.log('opened',o);if(o[0]!=='BCD')fails.push('first list '+o[0]);
let bs=await bars();console.log('bars',JSON.stringify(bs));
if(JSON.stringify(bs)!==JSON.stringify(['Current study [Copy]','1.5 years before [Drop]','2.5 years before [Drop]','4 years before [Close all] [Drop]']))fails.push('bars '+JSON.stringify(bs));
const moved=await p.evaluate(()=>{const f=document.querySelector('#FrameView1_IV_Tile0'),t=f.querySelector('.TLRegion_TO_IV'),bar=f.querySelector('.vt-cmpbar');return t.getBoundingClientRect().top>=bar.getBoundingClientRect().bottom});
if(!moved)fails.push('overlay text not below the bar');
const mid=await p.evaluate(()=>{const b=document.querySelector('#FrameView1_IV_Tile0 .vt-cmpbar'),a=b.querySelector('.vt-cb-age').getBoundingClientRect(),r=b.getBoundingClientRect();return Math.abs((a.left+a.right)/2-(r.left+r.right)/2)<20});
if(!mid)fails.push('age not centred');
// Copy dates: the priors' dates, newest first, as plain text.
await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:(x)=>{window.__clip=x;return Promise.resolve()}}}));
await p.click('#FrameView0_IV_Tile0 .vt-cb-copy');await p.waitForTimeout(300);
const cp=await p.evaluate(()=>({clip:window.__clip,btn:document.querySelector('#FrameView0_IV_Tile0 .vt-cb-copy').textContent}));
console.log('copied',JSON.stringify(cp));if(cp.clip!=='MRIs from 1 Jul 2024, 1 Jul 2023 and 1 Jan 2022'||cp.btn!=='Copied')fails.push('copy dates '+JSON.stringify(cp));
await p.evaluate(()=>{document.querySelector('#FrameView0_IV_Tile0').__d.seriesKey='s2'});
await p.click('#FrameView1_IV_Tile0 .vt-cb-drop');await p.waitForTimeout(1500);
const sent=await p.evaluate(()=>window.__sent);const ls=sent[sent.length-1];if(ls[0]!=='s2'||ls[1]!=='T2 cor')fails.push('swapped series not kept '+JSON.stringify(ls));
o=await p.evaluate(()=>window.__opened);console.log('after drop',o);if(o[1]!=='CD')fails.push('after drop '+o[1]);
bs=await bars();console.log('bars',JSON.stringify(bs));if(bs.length!==3)fails.push('bars after drop '+bs.length);
await p.click('.vt-cb-close:not([style*="none"])');await p.waitForTimeout(1500);
const st=await p.evaluate(()=>({gen:window.__step.generated,bars:document.querySelectorAll('.vt-cmpbar').length}));if(st.gen||st.bars)fails.push('close '+JSON.stringify(st));
await p.evaluate(()=>window.__go());await p.waitForTimeout(500);
o=await p.evaluate(()=>window.__opened);console.log('again',o);if(o[2]!=='BCD')fails.push('drop not forgotten after close '+o[2]);
console.log(fails.length||errs.length?'FAIL':'PASS',fails,errs);await b.close();if(fails.length||errs.length)process.exit(1)})();
