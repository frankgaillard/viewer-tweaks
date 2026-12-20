const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()!=='log')errs.push(m.text())});
await p.goto('file://'+__dirname+'/mock.html');await p.addScriptTag({content:fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8')});await p.waitForTimeout(500);
const st=()=>p.evaluate(()=>window.__tvms.map(t=>{const r=t.getTileModel().render;return r.type+':'+[r.v.x,r.v.y,r.v.z].map(x=>+x.toFixed(3)).join(',')+'@'+[r.c.x,r.c.y,r.c.z].map(x=>+x.toFixed(1)).join(',')}).join('  '));
const H=(act,src,plane)=>p.evaluate(([a,s,pl])=>{const e=[...document.querySelectorAll('[data-act="'+a+'"]')].find(e=>e.dataset.src===s&&(!pl||e.dataset.plane===pl));if(!e)return null;return (e=>{if(e.getPointAtLength){const s=e.ownerSVGElement,q=e.getPointAtLength(Math.min(15,e.getTotalLength()/2)),pt=s.createSVGPoint();pt.x=q.x;pt.y=q.y;const o=pt.matrixTransform(s.getScreenCTM());return [o.x,o.y]}const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})(e)},[act,src,plane]);
console.log('start',await st());
console.log('svgs',await p.evaluate(()=>[...document.querySelectorAll('.vt-mpr-svg')].map(s=>s.parentElement.dataset.vtMpr).join()));
// pick coronal line in axial: rotate coronal handle in axial 20 deg-ish
let h=await H('rotate','Axial','Coronal');await p.mouse.move(...h);await p.mouse.down();await p.mouse.move(h[0],h[1]+50,{steps:5});await p.mouse.up();await p.waitForTimeout(400);
console.log('after pick+rotate coronal',await st());
// move coronal line in sagittal tile
h=await H('rotate','Sagittal','Coronal');const c=await H('centre','Sagittal');
await p.mouse.move((h[0]+c[0])/2,(h[1]+c[1])/2);await p.mouse.down();await p.mouse.move((h[0]+c[0])/2+30,(h[1]+c[1])/2+30,{steps:4});await p.mouse.up();await p.waitForTimeout(400);
console.log('after move coronal',await st());
// fourth tile: no lines; a Shift-drag in its middle tumbles the whole set, which stays perpendicular
console.log('fourth tile svg',await p.evaluate(()=>!!window.__tvms[2].getTileView().getTileViewportDiv().querySelector('.vt-mpr-svg')),'tumble attr',await p.evaluate(()=>window.__tvms[2].getTileView().getTileViewportDiv().hasAttribute('data-vt-tumble')));
const ot=await p.evaluate(()=>{const r=window.__tvms[2].getTileView().getTileViewportDiv().getBoundingClientRect();return [r.left+r.width/2+40,r.top+r.height/2+60]});
// a click with a 2 px wobble: nothing changes, and the viewer sees the mousedown and mouseup but no moves
await p.evaluate(()=>{window.__ev=[];for(const t of ['mousedown','mousemove','mouseup','pointermove'])document.addEventListener(t,()=>window.__ev.push(t))});
const s0=await st();await p.mouse.move(...ot);await p.evaluate(()=>window.__ev.length=0);await p.mouse.down();await p.mouse.move(ot[0]+2,ot[1]+1);await p.mouse.up();await p.waitForTimeout(300);
const ev=await p.evaluate(()=>[...new Set(window.__ev)].join());console.log('wobble click unchanged',(await st())===s0,'viewer saw',ev);
if((await st())!==s0||ev!=='mousedown,mouseup')errs.push('wobble check failed');
const before=await st();
await p.evaluate(()=>{window.__ups=[];window.__downs=0;window.__clicks=0;document.addEventListener('mousedown',()=>window.__downs++);document.addEventListener('mouseup',e=>window.__ups.push([e.clientX,e.clientY]));document.addEventListener('click',()=>window.__clicks++)});
await p.keyboard.down('Shift');await p.mouse.move(...ot);await p.mouse.down();await p.mouse.move(ot[0]+60,ot[1]+30,{steps:6});
const cur=await p.evaluate(()=>getComputedStyle(document.body).cursor.slice(0,12));await p.mouse.up();await p.keyboard.up('Shift');await p.waitForTimeout(400);
const after=await st();
const ups=await p.evaluate(()=>window.__ups),clicks=await p.evaluate(()=>window.__clicks),downs=await p.evaluate(()=>window.__downs);console.log('viewer saw during tumble: downs',downs,'ups',ups.length,'clicks',clicks);
if(ups.length!==0||downs!==0||clicks!==0)errs.push('tumble release check failed');
const chk=await p.evaluate(()=>{const R=window.__tvms.map(t=>t.getTileModel().render);const v=i=>[R[i].v.x,R[i].v.y,R[i].v.z];const d=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 return {orth:[d(v(0),v(1)),d(v(0),v(3)),d(v(1),v(3))].map(x=>Math.abs(x)<1e-6),fourthMatchesSel:Math.abs(Math.abs(d(v(2),v(1)))-1)<1e-6||Math.abs(Math.abs(d(v(2),v(0)))-1)<1e-6||Math.abs(Math.abs(d(v(2),v(3)))-1)<1e-6}});
console.log('after tumble in fourth',after,'changed',after!==before,JSON.stringify(chk),'cursor',cur);
const parts=(x)=>x.split('  '),B=parts(before),A=parts(after);
const othersKept=[0,1,3].every(i=>B[i]===A[i]),fourthTurned=B[2]!==A[2];
const olines=await p.evaluate(()=>document.querySelectorAll('[data-act="orotate"]').length);
console.log('tumble: other three kept',othersKept,'fourth turned',fourthTurned,'oblique line handles',olines);
if(!othersKept||!fourthTurned||!olines||chk.orth.includes(false)||!cur.startsWith('url('))errs.push('tumble check failed');
// Turn the fourth tile's line in the axial tile: only the fourth changes.
const OL=await p.evaluate(()=>{const e=[...document.querySelectorAll('[data-act="orotate"]')].find(e=>e.dataset.src==='Axial');if(!e)return null;const s=e.ownerSVGElement,q=e.getPointAtLength(70),pt=s.createSVGPoint();pt.x=q.x;pt.y=q.y;const o=pt.matrixTransform(s.getScreenCTM());return [o.x,o.y]});
const o0=await st();
if(OL){await p.mouse.move(...OL);await p.mouse.down();await p.mouse.move(OL[0]+25,OL[1]+40,{steps:5});await p.mouse.up();await p.waitForTimeout(300);}
const o1=await st(),P0=parts(o0),P1=parts(o1);
console.log('oblique line turned: other three kept',[0,1,3].every(i=>P0[i]===P1[i]),'fourth turned',P0[2]!==P1[2]);
if(!OL||![0,1,3].every(i=>P0[i]===P1[i])||P0[2]===P1[2])errs.push('oblique line check failed');
// A click on the picked plane's own line (in another tile) also puts it back.
await p.keyboard.down('Shift');await p.mouse.move(...ot);await p.mouse.down();await p.mouse.move(ot[0]-40,ot[1]+20,{steps:5});await p.mouse.up();await p.keyboard.up('Shift');await p.waitForTimeout(300);
const AL=await p.evaluate(()=>{const e=[...document.querySelectorAll('[data-act="move"]')].find(e=>{const sel=localStorage.getItem('vt-mpr-sel')||'Axial';return e.dataset.plane===sel&&e.dataset.src!==sel});if(!e)return null;const s=e.ownerSVGElement,q=e.getPointAtLength(e.getTotalLength()*0.5),pt=s.createSVGPoint();pt.x=q.x;pt.y=q.y;const o=pt.matrixTransform(s.getScreenCTM());return [o.x,o.y]});
const freeBefore=await p.evaluate(()=>document.querySelectorAll('[data-act="orotate"]').length);
if(AL){await p.mouse.move(...AL);await p.mouse.down();await p.mouse.up();await p.waitForTimeout(400);}
const freeAfter=await p.evaluate(()=>document.querySelectorAll('[data-act="orotate"]').length);
console.log('click on the picked plane line: oblique lines before',freeBefore,'after',freeAfter);
if(!AL||!freeBefore||freeAfter)errs.push('click on picked line check failed');
// Pressing another plane's line puts the fourth tile back on that plane.
await p.keyboard.down('Shift');await p.mouse.move(...ot);await p.mouse.down();await p.mouse.move(ot[0]+40,ot[1]+20,{steps:5});await p.mouse.up();await p.keyboard.up('Shift');await p.waitForTimeout(300);
const ML=await p.evaluate(()=>{const e=[...document.querySelectorAll('[data-act="move"]')].find(e=>e.dataset.src==='Axial'&&e.dataset.plane==='Sagittal');const s=e.ownerSVGElement,q=e.getPointAtLength(e.getTotalLength()*0.5),pt=s.createSVGPoint();pt.x=q.x;pt.y=q.y;const o=pt.matrixTransform(s.getScreenCTM());return [o.x,o.y]});
await p.mouse.move(...ML);await p.mouse.down();await p.mouse.up();await p.waitForTimeout(400);
const back=await p.evaluate(()=>{const R=window.__tvms.map(t=>t.getTileModel().render);const d=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;return {sag:Math.abs(Math.abs(d(R[2].v,R[3].v))-1)<1e-6,lines:document.querySelectorAll('[data-act="orotate"]').length}});
console.log('after picking sagittal: fourth on sagittal',back.sag,'oblique lines',back.lines);
if(!back.sag||back.lines)errs.push('pick back check failed');
// left held + right click: the viewer gets the left press, then the right press, and the drag after it
await p.evaluate(()=>{window.__seq=[];for(const k of ['mousedown','mouseup','mousemove'])document.addEventListener(k,e=>{const l=window.__seq;const x=k==='mousemove'?'move':k.replace('mouse','')+e.button;if(l[l.length-1]!==x)l.push(x)})});
const rb=await st();await p.mouse.move(...ot);await p.evaluate(()=>window.__seq.length=0);await p.mouse.down();await p.mouse.move(ot[0]+40,ot[1]+10,{steps:4});const rt1=await st();
await p.mouse.down({button:'right'});await p.mouse.up({button:'right'});const rt2=await st();const handed=await p.evaluate(()=>document.documentElement.classList.contains('vt-handed'));await p.mouse.move(ot[0]+70,ot[1]+40,{steps:4});await p.mouse.up();await p.waitForTimeout(300);
const seq=await p.evaluate(()=>window.__seq.join());const rt3=await st();const unhanded=!(await p.evaluate(()=>document.documentElement.classList.contains('vt-handed')));console.log('viewer pointer while handed over',handed,'tumble pointer back after',unhanded);if(!handed||!unhanded)errs.push('hand-over pointer check failed');console.log('left+right: turned before',rt1!==rb,'kept',rt3===rt2,'viewer saw',seq);
if(rt1===rb||rt3!==rt2||seq!=='down0,down2,up2,move,up0')errs.push('left+right check failed');
// same without moving first
await p.mouse.move(...ot);await p.evaluate(()=>window.__seq.length=0);await p.mouse.down();await p.mouse.down({button:'right'});await p.mouse.up({button:'right'});await p.mouse.up();await p.waitForTimeout(300);
const seq2=await p.evaluate(()=>window.__seq.join());console.log('left+right still: viewer saw',seq2);
if(seq2!=='down0,down2,up2,up0')errs.push('left+right still check failed');
console.log('sel line widths',await p.evaluate(()=>[...document.querySelectorAll('.vt-line')].map(l=>l.getAttribute('stroke-width')).join()));
await p.screenshot({path:__dirname+'/obl.png'});console.log('errors',errs);await b.close();})();
