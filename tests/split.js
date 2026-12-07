// The 2x2 split: drag the line between the tiles, the viewer lays them out
// at the new sizes, the split survives a window resize, and a double-click
// on the line puts it back to halves.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('file://'+__dirname+'/split.html');await p.evaluate(()=>localStorage.clear());await p.reload();
await p.addScriptTag({content:fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8')});await p.waitForTimeout(400);
const dims=()=>p.evaluate(()=>window.__f.tileVMArray.map(t=>t.div.style.width+'/'+t.div.style.height+'@'+t.div.style.left+','+t.div.style.top+' cv'+t.cv.width).join(' '));
const mid=(sel)=>p.evaluate(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]},sel);
console.log('handles',await p.evaluate(()=>document.querySelectorAll('.vt-split > [data-ax]').length),'start',await dims());
if(await p.evaluate(()=>document.querySelectorAll('.vt-split > [data-ax]').length)!==3)errs.push('no handles');
// drag the vertical line 100 px right
let v=await mid('.vt-split .vt-sv');await p.evaluate(()=>window.__seen=[]);await p.evaluate(()=>{for(const k of ['mousedown','mouseup','click'])document.getElementById('FrameView0_IV').addEventListener(k,()=>window.__seen.push(k))});
await p.mouse.move(v[0],v[1]+150);await p.mouse.down();await p.mouse.move(v[0]+100,v[1]+150,{steps:5});await p.waitForTimeout(300);
// While dragging the tiles follow in the page only (no server redraw yet):
// tile 0's box is wider, its picture is shifted to stay centred, and the
// viewer's own sizes are unchanged until release.
const live=await p.evaluate(()=>{const t=window.__f.tileVMArray[0];return{box:Math.round(t.div.getBoundingClientRect().width),cv:t.cv.style.transform,model:t.tileDimension.width,calls:window.__calls.filter(c=>c==='changed:16384').length}});
console.log('while dragging',JSON.stringify(live));if(!(live.box>=480&&/translate\([\d.]+px, [\d.]+px\) scale\([\d.]+\)/.test(live.cv)&&live.model===400))errs.push('tiles do not follow while dragging');
await p.mouse.up();await p.waitForTimeout(300);
const d1=await dims();const w=await p.evaluate(()=>window.__f.tileVMArray.map(t=>t.tileDimension.width));console.log('after drag right',d1,'viewer saw',await p.evaluate(()=>window.__seen.join()));
if(!(w[0]>=495&&w[0]<=505&&w[1]===800-w[0]&&w[2]===w[0]&&w[3]===w[1]))errs.push('drag x failed '+w);
if(await p.evaluate(()=>window.__seen.length))errs.push('viewer saw the handle press');
if(!(await p.evaluate(()=>window.__calls.includes('changed:16384'))))errs.push('no re-render');
if(!d1.includes('cv'+w[0]))errs.push('canvas not resized');
// the loader sizes every picture by the first tile while scrolling: with
// the split each picture keeps its own tile's size
// (the overlay too, and a second argument passed on); a picture of no tile
// is left alone
const ld=await p.evaluate(()=>{const ts=window.__f.tileVMArray,r0=ts[0].getViewportRect();return ts.map(t=>{t.img.updateTransform(r0,'p');return t.img.vp+'/'+t.img.overlayData.vp+'/'+t.tileDimension.width+'x'+t.tileDimension.height+'/'+t.img.paired})});
console.log('loader sizes',JSON.stringify(ld));if(ld.some(x=>{const [a,o,b,q]=x.split('/');return a!==b||o!==b||q!=='p'}))errs.push('loader size not per tile');
const stray=await p.evaluate(()=>{const i=new window.vendor.app.viewer.VolumeData(),r0=window.__f.tileVMArray[0].getViewportRect();i.updateTransform(r0);return i.vp===r0.width+'x'+r0.height});if(!stray)errs.push('stray picture changed');
// the handle follows
v=await mid('.vt-split .vt-sv');const t1=await p.evaluate(()=>{const a=document.getElementById('FrameView0_IV_Tile0').getBoundingClientRect(),b=document.getElementById('FrameView0_IV_Tile1').getBoundingClientRect();return (a.right+b.left)/2});console.log('handle at',v[0],'gap at',t1);
if(Math.abs(v[0]-t1)>1)errs.push('handle not on the gap');
// centre knob: both lines lit and the overlays hidden on hover; yellow while dragged
const look=()=>p.evaluate(()=>{const g=(s)=>{const cs=getComputedStyle(document.querySelector(s),'::after');return cs.opacity+' '+cs.backgroundColor};return {hov:document.documentElement.classList.contains('vt-split-hover'),v:g('.vt-split .vt-sv'),h:g('.vt-split .vt-sh')}});
await p.evaluate(()=>{const t0=document.getElementById('FrameView0_IV_Tile0'),t1=document.getElementById('FrameView0_IV_Tile1');const o=document.createElement('div');o.id='vt-test-ov';t0.appendChild(o);const sv=document.createElementNS('http://www.w3.org/2000/svg','svg');sv.setAttribute('class','vt-mpr-svg');t0.appendChild(sv);const li=document.createElement('div');li.className='LinkIcons_IR_IV';li.id='vt-test-li';t1.appendChild(li);});
const vis=(id)=>p.evaluate(i=>getComputedStyle(document.getElementById(i)).visibility,id);
await p.mouse.move(50,850);await p.waitForTimeout(200);
if(await vis('vt-test-li')!=='hidden')errs.push('MPR link icons not hidden');
if(await vis('vt-test-ov')!=='visible')errs.push('overlay hidden before hover');
let c=await mid('.vt-split .vt-sc');await p.mouse.move(c[0]+100,c[1]+100);await p.mouse.move(...c);await p.waitForTimeout(300);
if(await vis('vt-test-ov')!=='hidden')errs.push('overlay not hidden on hover');
let lk=await look();console.log('centre hover',JSON.stringify(lk));if(!lk.hov||!lk.v.startsWith('1 rgba(91')||!lk.h.startsWith('1 rgba(91'))errs.push('centre hover: '+JSON.stringify(lk));
await p.mouse.down();await p.mouse.move(c[0]-100,c[1]-60,{steps:3});await p.waitForTimeout(50);lk=await look();console.log('centre drag',JSON.stringify(lk));
if(!lk.v.startsWith('1 rgb(255, 195, 0)')||!lk.h.startsWith('1 rgb(255, 195, 0)'))errs.push('drag not yellow: '+JSON.stringify(lk));
await p.mouse.move(c[0]-200,c[1]-120,{steps:2});await p.mouse.up();await p.waitForTimeout(300);
await p.mouse.move(50,850);await p.waitForTimeout(250);lk=await look();if(lk.hov||lk.v.startsWith('1 ')||lk.h.startsWith('1 '))errs.push('hover left on: '+JSON.stringify(lk));
if(await vis('vt-test-ov')!=='visible')errs.push('overlay still hidden after leaving');
// dragging the vertical line across the centre must not light the horizontal one
{const v0=await mid('.vt-split .vt-sv');const cc=await mid('.vt-split .vt-sc');await p.mouse.move(v0[0],cc[1]-80);await p.mouse.down();await p.mouse.move(v0[0]+2,cc[1]-40,{steps:2});await p.mouse.move(v0[0]+4,cc[1],{steps:3});await p.waitForTimeout(150);
const l2=await look();console.log('cross centre',JSON.stringify(l2));if(l2.h.startsWith('1 '))errs.push('other line lit mid-drag: '+JSON.stringify(l2));
await p.mouse.up();await p.mouse.move(50,850);await p.waitForTimeout(250);}
await p.evaluate(()=>{for(const i of ['vt-test-ov','vt-test-li'])document.getElementById(i).remove();document.querySelector('#FrameView0_IV_Tile0 .vt-mpr-svg').remove();});
const w2=await p.evaluate(()=>window.__f.tileVMArray.map(t=>[t.tileDimension.width,t.tileDimension.height]));console.log('after centre drag',JSON.stringify(w2));
if(!(w2[0][0]<w[0]-150&&w2[0][1]<300&&w2[2][1]===800-w2[0][1]))errs.push('centre drag failed');
// a window resize: the viewer lays out again, the split stays
await p.evaluate(()=>window.__f.setFrameSize(604,404));await p.waitForTimeout(250);
const w3=await p.evaluate(()=>window.__f.tileVMArray.map(t=>[t.tileDimension.width,t.tileDimension.height]));console.log('after resize',JSON.stringify(w3));
const fx=w2[0][0]/800,fx3=w3[0][0]/600;if(Math.abs(fx-fx3)>0.01||w3[0][0]+w3[1][0]!==600)errs.push('split lost on resize');
// stored
console.log('stored',await p.evaluate(()=>localStorage.getItem('vt-mpr-split')));
// double-click the vertical line: halves across, height kept
v=await mid('.vt-split .vt-sv');await p.mouse.dblclick(v[0],v[1]+100);await p.waitForTimeout(300);
const w4=await p.evaluate(()=>window.__f.tileVMArray.map(t=>[t.tileDimension.width,t.tileDimension.height]));console.log('after double-click',JSON.stringify(w4));
if(w4[0][0]!==300||w4[0][1]!==w3[0][1])errs.push('double-click reset failed');
// planes off (Alt+Shift+M): equal again, no handles; back on: the split returns
c=await mid('.vt-split .vt-sc');await p.mouse.move(...c);await p.mouse.down();await p.mouse.move(c[0]+60,c[1]+40,{steps:4});await p.mouse.up();await p.waitForTimeout(300);
const s1=await p.evaluate(()=>window.__f.tileVMArray[0].tileDimension.width);
await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(400);
const off=await p.evaluate(()=>[window.__f.tileVMArray[0].tileDimension.width,document.querySelectorAll('.vt-split').length]);
await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(400);
const on=await p.evaluate(()=>[window.__f.tileVMArray[0].tileDimension.width,document.querySelectorAll('.vt-split').length]);
console.log('split',s1,'off',JSON.stringify(off),'on',JSON.stringify(on));
if(s1===300||off[0]!==300||off[1]!==0||on[0]!==s1||on[1]!==1)errs.push('off/on check failed');
// a click in a tile still reaches the viewer
await p.evaluate(()=>window.__seen=[]);const tc=await mid('#FrameView0_IV_Tile3');await p.mouse.click(...tc);console.log('tile click viewer saw',await p.evaluate(()=>window.__seen.join()));
if(await p.evaluate(()=>window.__seen.join())!=='mousedown,mouseup,click')errs.push('tile click blocked');
await p.screenshot({path:__dirname+'/split.png'});console.log('errors',errs);await b.close();if(errs.length)process.exitCode=1;})();
