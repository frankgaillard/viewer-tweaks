// The fourth view's line in the other three: its inner half moves the plane
// across, its outer half turns it. Shift over any view shows Reset, Max and
// Min there: Max goes up (view alone, then plane alone), Min comes back down.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('file://'+__dirname+'/mock.html');
await p.evaluate(()=>{const g=document.getElementById('g'),w=document.createElement('div');w.id='FrameView0';g.parentNode.insertBefore(w,g);w.appendChild(g);});
await p.evaluate(()=>{const V=window.vendor.app.viewer;const fvm=V.MainViewModel.getInstance().getFrameViewModel(0);
 V.ViewerType={ThreeD:4};fvm.getViewerType=()=>4;window.__alone=false;window.__keys=[0,1];window.__resets=[];
 V.ActionMessageType=Object.assign(V.ActionMessageType||{},{ResetAll:777});V.ViewType=Object.assign(V.ViewType||{},{Tile:3});
 const base=V.MainViewModel.getInstance;V.MainViewModel.getInstance=()=>Object.assign(base(),{getFrameVMKeys:()=>window.__keys,isSingleMode:()=>window.__alone,
   getEventHandler:()=>({executeActionByType:(a,vt,x,e,t)=>window.__resets.push([a,vt,window.__tvms.indexOf(t)])})});
 // The viewer's own double-click (two presses within 500 ms) shows the view alone, or all views again.
 window.__synth=0;let last=0;document.addEventListener('mousedown',(e)=>{if(e.isTrusted)return;window.__synth++;const now=Date.now();if(now-last<500){window.__alone=!window.__alone;last=0;}else last=now;});
 const quad=window.__tvms.slice();window.__switch=[];
 V.Action3d={switchTo3D:(t,f,planes,defPlane)=>{window.__switch.push(planes.length);V.Action3d.update3dViewportAsync(t,f,null,planes,defPlane,null,null,null,()=>{});},
  update3dViewportAsync:(t,f,img,planes,defPlane,dp,h,id,cb)=>{setTimeout(()=>{
   if(planes.length===1){const tile=document.getElementById('g');const r4=quad[2].getTileModel().render;const r=new V.Rendering3DStatus(3,[r4.v.x,r4.v.y,r4.v.z],[r4.u.x,r4.u.y,r4.u.z]);r.c={...r4.c};
     const s={changedProperty:()=>{},isQuadrantView:()=>false,getTileModel:()=>({render:r}),getTileView:()=>({getTileViewportDiv:()=>tile})};window.__single=s;fvm.getTileViewModelArray=()=>[s];cb(true);}
   else{const r1=window.__single.getTileModel().render,r4=quad[2].getTileModel().render;r4.v=new V.Vector(r1.v.x,r1.v.y,r1.v.z);r4.u=new V.Vector(r1.u.x,r1.u.y,r1.u.z);r4.c={...r1.c};fvm.getTileViewModelArray=()=>quad;cb(true);}},300);}};});
await p.addScriptTag({content:fs.readFileSync(path.join(__dirname,'..','viewer-tweaks.user.js'),'utf8')});await p.waitForTimeout(600);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],sub=(a,b)=>a.map((x,i)=>x-b[i]);
const f4=()=>p.evaluate(()=>{const r=window.__tvms[2].getTileModel().render;return {v:[r.v.x,r.v.y,r.v.z],c:[r.c.x,r.c.y,r.c.z]}});
// 1. Tumble the fourth view (Shift + drag in its middle) so it has a line of its own.
const R=await p.evaluate(()=>{const r=window.__tvms[2].getTileView().getTileViewportDiv().getBoundingClientRect();return {cx:r.left+r.width/2,cy:r.top+r.height/2}});
await p.keyboard.down('Shift');await p.mouse.move(R.cx+10,R.cy+10);await p.mouse.down();await p.mouse.move(R.cx+50,R.cy+30,{steps:6});await p.mouse.up();await p.keyboard.up('Shift');await p.waitForTimeout(400);
const n=await p.evaluate(()=>({move:document.querySelectorAll('[data-act="omove"]').length,turn:document.querySelectorAll('[data-act="orotate"]').length}));
console.log('green line handles',JSON.stringify(n));if(n.move<4||n.turn<4)errs.push('green line handles '+JSON.stringify(n));
// 2. Drag the inner half of its line in the axial view 30 px across: same plane, moved along its normal.
const H=await p.evaluate(()=>{const e=[...document.querySelectorAll('[data-act="omove"]')].find(e=>e.dataset.src==='Axial');const s=e.ownerSVGElement,L=e.getTotalLength(),m=s.getScreenCTM();
  const at=(k)=>{const q=e.getPointAtLength(k),pt=s.createSVGPoint();pt.x=q.x;pt.y=q.y;const o=pt.matrixTransform(m);return [o.x,o.y]};const a=at(L*0.5),b=at(L*0.5+5),d=Math.hypot(b[0]-a[0],b[1]-a[1]);return {x:a[0],y:a[1],nx:-(b[1]-a[1])/d,ny:(b[0]-a[0])/d,cur:e.style.cursor.slice(0,4)}});
let a=await f4();await p.mouse.move(H.x,H.y);await p.mouse.down();await p.mouse.move(H.x+H.nx*30,H.y+H.ny*30,{steps:6});await p.mouse.up();await p.waitForTimeout(400);let z=await f4();
const same=Math.abs(Math.abs(dot(a.v,z.v))-1)<1e-6,mv=dot(sub(z.c,a.c),a.v);
// how far its line moved in the axial view
const H2=await p.evaluate(()=>{const e=[...document.querySelectorAll('[data-act="omove"]')].find(e=>e.dataset.src==='Axial');const s=e.ownerSVGElement,m=s.getScreenCTM(),q=e.getPointAtLength(0),pt=s.createSVGPoint();pt.x=q.x;pt.y=q.y;const o=pt.matrixTransform(m);return [o.x,o.y]});
const across=(H2[0]-H.x)*H.nx+(H2[1]-H.y)*H.ny;
console.log('green line moved: same plane',same,'along its normal',mv.toFixed(2),'mm; line moved across',across.toFixed(1),'px for 30; cursor',H.cur);
if(!same||Math.abs(mv)<3||Math.abs(across-30)>2)errs.push('green line move failed');
// 3. Shift over the axial view (not alone yet): Reset, Max and Min there; Min greyed.
const AX=await p.evaluate(()=>{const r=window.__tvms[0].getTileView().getTileViewportDiv().closest('.TileView_IV').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}});
const tools=async()=>p.evaluate(()=>{const e=document.getElementById('vt-tools');if(!e||!e.classList.contains('vt-on'))return null;const r=e.getBoundingClientRect();return {l:r.left,b:r.bottom,dis:[...e.children].filter(c=>c.classList.contains('vt-dis')).map(c=>c.dataset.tool).join()}});
await p.keyboard.down('Shift');await p.mouse.move(AX.l+AX.w*0.7,AX.t+AX.h*0.3);await p.waitForTimeout(150);let tl=await tools();
console.log('tools over axial',JSON.stringify(tl));if(!tl||tl.l>AX.l+60||tl.b<AX.t+AX.h-90||tl.dis!=='min')errs.push('tools over axial '+JSON.stringify(tl));
// 4. Max: the viewer's double-click (view alone), then this plane alone.
await p.click('#vt-max');await p.waitForTimeout(80);await p.click('#vt-max');await p.waitForTimeout(1500);
let st=await p.evaluate(()=>({alone:window.__alone,synth:window.__synth,sw:window.__switch.join()}));console.log('after max',JSON.stringify(st));
if(!st.alone||st.synth!==2||st.sw!=='1')errs.push('max '+JSON.stringify(st));
await p.mouse.move(AX.l+AX.w*0.7,AX.t+AX.h*0.3+5);await p.waitForTimeout(150);tl=await tools();console.log('tools when alone',JSON.stringify(tl));if(!tl||tl.dis!=='max')errs.push('tools alone '+JSON.stringify(tl));
// 5. Min: back to the four planes, then all views.
await p.click('#vt-min');await p.waitForTimeout(2500);
st=await p.evaluate(()=>({alone:window.__alone,synth:window.__synth,sw:window.__switch.join()}));console.log('after min',JSON.stringify(st));
if(st.alone||st.synth!==4||st.sw!=='1,4')errs.push('min '+JSON.stringify(st));
// 6. Reset over the axial view: the whole MPR.
await p.mouse.move(AX.l+AX.w*0.7,AX.t+AX.h*0.3);await p.waitForTimeout(150);await p.click('#vt-reset');await p.waitForTimeout(700);await p.keyboard.up('Shift');
const rr=await p.evaluate(()=>JSON.stringify(window.__resets));const ol=await p.evaluate(()=>document.querySelectorAll('[data-act="omove"]').length);
console.log('reset over axial',rr,'green lines left',ol);if(rr!=='[[777,3,0],[777,3,1],[777,3,2],[777,3,3]]'||ol)errs.push('reset over axial');
console.log(errs.length?'FAIL':'ok',errs);await b.close();if(errs.length)process.exit(1);})();
