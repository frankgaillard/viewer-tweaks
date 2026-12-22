// Co-registration of a prior: Shift shows Co-register on the prior's bar;
// a landmark clicked in the current study and in the prior links them, and
// scrolling the current study then moves the prior's view in the same
// plane to the same anatomy (not a view in another plane). Made-up studies
// and geometry only.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:500}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(/co-registration sync/.test(m.text()))console.log(m.text().split('\n').slice(-14).join('\n'))});
const src=fs.readFileSync(path.join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
await p.setContent('<html><body style="margin:0;background:#000"><div id="wrap" style="display:flex;height:400px"></div></body></html>');
await p.evaluate(()=>{
  const id=(u)=>({studyInstanceId:u,dataSource:'P'}),isM=(a,b)=>!!a&&!!b&&a.studyInstanceId===b.studyInstanceId;
  // Axial stacks: 40 slices 5 mm apart; the prior's table is 30 mm further on (its z = 5k + 30).
  // A coronal stack in the prior too (y = 5k).
  const stack=(sid,uu,n,pos,cos)=>({uuid:uu,modality:'MR',images:[...Array(n)].map((_,k)=>({iuid:uu+'.'+k,studyId:sid,pos:pos(k).join('\\'),psize:'2\\2',cos,cols:100,rows:100}))});
  const cur={studyId:id('CUR'),dateTime:'2026-01-01T10:00:00'},pri={studyId:id('P1'),dateTime:'2024-01-01T10:00:00'};
  cur.series=[stack(cur.studyId,'ca',40,(k)=>[-100,-100,5*k],'1\\0\\0\\0\\1\\0')];
  pri.series=[stack(pri.studyId,'pa',40,(k)=>[-100,-100,5*k+30],'1\\0\\0\\0\\1\\0'),stack(pri.studyId,'pc',40,(k)=>[-100,5*k,100],'1\\0\\0\\0\\0\\-1')];
  const SC={currentStudy:cur,currentStudyId:cur.studyId,sameViewComparisons:[pri],getStudy:(x)=>[cur,pri].find(h=>isM(h.studyId,x))};
  window.__step={generated:true,name:'Compare T2'};
  const w=document.getElementById('wrap');const tiles=[];
  const mk=(st,sr,j0,fi)=>{const f=document.createElement('div');f.id='FrameView'+fi+'_IV_Tile0';f.style.cssText='position:relative;flex:1;border:1px solid #333';
    f.innerHTML='<div class="vp" style="position:absolute;inset:0"></div>';w.appendChild(f);const vp=f.querySelector('.vp');
    const t={j:j0,steps:0};const d={seriesKey:sr.uuid,get imgInfo(){return Object.assign({studyId:st.studyId},sr.images[t.j])},
      getTransformation:()=>{const r=vp.getBoundingClientRect();return {imageLeftTopInViewport:{x:0,y:0,z:0},imageRightTopInViewport:{x:r.width,y:0,z:0},imageLeftBottomInViewport:{x:0,y:r.height,z:0}}}};
    Object.assign(t,{getTileView:()=>({getTileViewportDiv:()=>vp}),getTileModel:()=>({getImageData:()=>d}),getImageDataIndex:()=>t.j});tiles.push(t);return t;};
  window.__t=[mk(cur,cur.series[0],10,0),mk(pri,pri.series[0],9,1),mk(pri,pri.series[1],5,2)];
  class MVM{notifyContainer(){}getFrameVMKeys(){return tiles.map((t,i)=>i)}getFrameViewModel(k){return{getTileViewModelArray:()=>[tiles[k]]}}
    getEventHandler(){return{executeActionByType:(a,vt,x,e,t)=>{const g=t.gain||1;if(a===1)t.j=Math.min(39,t.j+g);if(a===2)t.j=Math.max(0,t.j-g);t.steps++;}}}}
  const inst=new MVM();MVM.getInstance=()=>inst;
  window.vendor={app:{viewer:{MainViewModel:MVM,ActionMessageType:{NextSlice:1,PrevSlice:2},ViewType:{Tile:3},ExtOperation:{SameSeriesComparisons:10},LayoutLocalText:{G3087:'Compare'},LayoutHelper:{viewerReady:true},
    LayoutManager:{instance:{layoutModel:{getStep:()=>window.__step}}},StudyIdentifier:{isMatching:isM},StudyContext:SC,StudyService:{patientHistoryMap:{p:[cur,pri]}}}}};
});
await p.addScriptTag({content:src});await p.waitForTimeout(1600);
const fails=[];
const vis=(sel)=>p.evaluate((s)=>[...document.querySelectorAll(s)].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.closest('[id^="FrameView"]').id),sel);
let r=await vis('.vt-cb-reg');console.log('co-register shown without Shift',r);if(r.length)fails.push('reg without shift');
await p.keyboard.down('Shift');await p.mouse.move(600,200);await p.waitForTimeout(100);
r=await vis('.vt-cb-reg');console.log('co-register shown with Shift',r);if(JSON.stringify(r)!=='["FrameView1_IV_Tile0","FrameView2_IV_Tile0"]')fails.push('reg with shift '+r);
// Esc cancels a co-registration started by mistake.
await p.click('#FrameView1_IV_Tile0 .vt-cb-reg');await p.keyboard.up('Shift');await p.keyboard.press('Escape');await p.waitForTimeout(100);
const esc=await p.evaluate(()=>({t:document.getElementById('vt-toast').textContent,c:document.documentElement.classList.contains('vt-creg')}));console.log('esc',JSON.stringify(esc));if(!/cancelled/.test(esc.t)||esc.c)fails.push('esc');
await p.evaluate(()=>{window.__seen=0;for(const v of document.querySelectorAll('.vp'))for(const ev of ['mousedown','mouseup','click'])v.addEventListener(ev,()=>window.__seen++);});
await p.keyboard.down('Shift');await p.click('#FrameView1_IV_Tile0 .vt-cb-reg');await p.keyboard.up('Shift');await p.waitForTimeout(100);
const box=async(i)=>p.evaluate((i)=>document.querySelector('#FrameView'+i+'_IV_Tile0 .vp').getBoundingClientRect().toJSON(),i);
// The same landmark: pixel (40, 60) of the current study's slice 10 (z 50) and of the prior's slice 9 (its z 75) -> current = prior - 25 mm in z.
const B0=await box(0),B1=await box(1);
const t0=await p.evaluate(()=>document.getElementById('vt-toast').textContent);
await p.mouse.click(B0.x+B0.width*0.405,B0.y+B0.height*0.605);await p.waitForTimeout(100);
const t1=await p.evaluate(()=>document.getElementById('vt-toast').textContent);
await p.mouse.click(B1.x+B1.width*0.405,B1.y+B1.height*0.605);await p.waitForTimeout(300);
const t2=await p.evaluate(()=>document.getElementById('vt-toast').textContent);
const seen=await p.evaluate(()=>window.__seen);console.log('landmark clicks reaching the viewer',seen);if(seen)fails.push('clicks reached the viewer '+seen);
console.log('prompts:',t0,'|',t1,'|',t2);if(!/current study/.test(t0)||!/same landmark/.test(t1)||!/^Linked/.test(t2))fails.push('prompts');
const age=await p.evaluate(()=>document.querySelector('#FrameView1_IV_Tile0 .vt-cb-age').textContent);console.log('bar',age);if(!/linked/.test(age))fails.push('bar not linked');
// Scroll the current study (as the wheel would: index changes with the mouse over it) to slice 20 (z 100) -> prior axial to its z 125 = slice 19; coronal untouched.
await p.mouse.move(B0.x+50,B0.y+50);await p.mouse.wheel(0,100);await p.evaluate(()=>{window.__t[0].j=20});await p.waitForTimeout(400);
let js=await p.evaluate(()=>window.__t.map(t=>t.j));console.log('after scrolling the current study',js);if(js[1]!==19||js[2]!==5)fails.push('follow '+js);
// Scroll the prior back (mouse over it) to slice 3 (its z 45 -> current z 20 = slice 4).
await p.mouse.move(B1.x+50,B1.y+50);await p.mouse.wheel(0,-100);await p.evaluate(()=>{window.__t[1].j=3});await p.waitForTimeout(400);
js=await p.evaluate(()=>window.__t.map(t=>t.j));console.log('after scrolling the prior',js);if(js[0]!==4||js[2]!==5)fails.push('follow back '+js);
// A thick-slice display: one next-slice step on the prior crosses 3 images. Current to slice 26 (z 130) -> prior slice 25 (its z 155), to within half a step.
await p.evaluate(()=>{window.__t[1].gain=3});
await p.mouse.move(B0.x+50,B0.y+50);await p.mouse.wheel(0,100);await p.evaluate(()=>{window.__t[0].j=26});await p.waitForTimeout(2500);
js=await p.evaluate(()=>window.__t.map(t=>t.j));console.log('thick prior',js);if(Math.abs(js[1]-25)>1)await p.evaluate(()=>window.vtCR());if(Math.abs(js[1]-25)>1||js[0]!==26)fails.push('thick '+js);
await p.evaluate(()=>{window.__t[1].gain=1});
// The viewer's own linked scrolling: each step of the prior also moves the current study a little later. No loop.
await p.evaluate(()=>{const eh=window.vendor.app.viewer.MainViewModel.getInstance().getEventHandler;window.vendor.app.viewer.MainViewModel.prototype.getEventHandler=function(){return{executeActionByType:(a,vt,x,e,t)=>{if(a===1)t.j=Math.min(39,t.j+1);if(a===2)t.j=Math.max(0,t.j-1);t.steps++;
  if(t===window.__t[1])setTimeout(()=>{const c=window.__t[0];c.j=Math.max(0,Math.min(39,c.j+(a===1?1:-1)));},50);}}};});
await p.mouse.move(B0.x+50,B0.y+50);await p.mouse.wheel(0,100);await p.evaluate(()=>{window.__t[0].j=12});await p.waitForTimeout(1500);
const s1=await p.evaluate(()=>window.__t[1].steps);await p.waitForTimeout(1500);const s2=await p.evaluate(()=>window.__t[1].steps);
js=await p.evaluate(()=>window.__t.map(t=>t.j));console.log('with the viewer echoing: views',js,'prior steps',s1,'then',s2);if(s2!==s1)fails.push('loop with echo '+s1+' '+s2);
const logN=await p.evaluate(()=>window.vtCR());if(!(logN>0))fails.push('no vtCR log');
// Unlink: no more following.
await p.keyboard.down('Shift');await p.mouse.move(600,200);await p.waitForTimeout(100);await p.click('#FrameView1_IV_Tile0 .vt-cb-unlink');await p.keyboard.up('Shift');
const pj=await p.evaluate(()=>window.__t[1].j);
await p.mouse.move(B0.x+50,B0.y+50);await p.mouse.wheel(0,100);await p.evaluate(()=>{window.__t[0].j=30});await p.waitForTimeout(400);
js=await p.evaluate(()=>window.__t.map(t=>t.j));console.log('after unlink',js);if(js[1]!==pj)fails.push('unlink '+js);
console.log(fails.length||errs.length?'FAIL':'PASS',fails,errs);await b.close();if(fails.length||errs.length)process.exit(1)})();
