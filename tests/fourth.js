// The fourth MPR view: a plain drag scrolls fast along its normal (way and
// speed from the menu); Shift + drag in the middle tumbles about the point
// at the tile's centre; Shift + drag near the edge turns the picture in its
// plane about that point; Shift shows a Reset button that puts it all back.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
await p.goto('file://'+__dirname+'/mock.html');
await p.evaluate(()=>{document.body.classList.add('Root_IV');const t=document.createElement('div');t.id='Base0_TB_LM';t.innerHTML='<div id="Lm_ToolBar"><button id="Lm_OpenSettings" class="btn_IV">S</button></div>';document.body.prepend(t);
  const v=window.vendor.app.viewer;window.__resets=[];v.ActionMessageType=Object.assign(v.ActionMessageType||{},{ResetAll:777});v.ViewType=Object.assign(v.ViewType||{},{Tile:3});
  const gi=v.MainViewModel.getInstance;v.MainViewModel.getInstance=()=>Object.assign(gi(),{getEventHandler:()=>({executeActionByType:(a,vt,x,e,t)=>window.__resets.push([a,vt,window.__tvms.indexOf(t)])})});});
await p.addScriptTag({content:src});await p.waitForTimeout(600);
const R=await p.evaluate(()=>{const r=window.__tvms[2].getTileView().getTileViewportDiv().getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}});
const f4=()=>p.evaluate(()=>{const r=window.__tvms[2].getTileModel().render;return {v:[r.v.x,r.v.y,r.v.z],u:[r.u.x,r.u.y,r.u.z],c:[r.c.x,r.c.y,r.c.z]}});
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],sub=(a,b)=>a.map((x,i)=>x-b[i]),near=(a,b,e=1e-3)=>a.every((x,i)=>Math.abs(x-b[i])<e);
const drag=async(x0,y0,x1,y1,shift)=>{if(shift)await p.keyboard.down('Shift');await p.mouse.move(x0,y0);await p.mouse.down();await p.mouse.move(x1,y1,{steps:6});
  const cur=await p.evaluate(()=>getComputedStyle(document.body).cursor.slice(0,12));await p.mouse.up();if(shift)await p.keyboard.up('Shift');await p.waitForTimeout(350);return cur;};
// 1. Plain drag up 40 px: the plane moves 20 mm (medium) along its normal, way as wheel up (-n); its direction stays.
let a=await f4();let cur=await drag(R.cx+20,R.cy+20,R.cx+20,R.cy-20,false);let z=await f4();
let mv=dot(sub(z.c,a.c),a.v);console.log('scroll: moved',mv.toFixed(2),'same plane',near(a.v,z.v),'cursor',cur);
if(Math.abs(mv+20)>0.5||!near(a.v,z.v)||!near(a.u,z.u))errs.push('scroll medium: '+mv);if(cur!=='ns-resize')errs.push('scroll cursor '+cur);
// 2. Menu: as wheel down, fastest: up 40 px is +80 mm.
await p.click('#vt-skin-more');await p.waitForTimeout(200);
await p.click('#vt-prefs button[data-up="flip"]');await p.click('#vt-prefs button[data-speed="4"]');
const pressed=await p.evaluate(()=>[...document.querySelectorAll('#vt-prefs .vt-seg button[aria-pressed="true"]')].map(b=>b.textContent).join());console.log('menu pressed',pressed);
if(pressed!=='as wheel down,Fastest')errs.push('menu pressed '+pressed);
const saved=await p.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('vt-prefs')).scroll));if(saved!=='{"up":"flip","speed":4}')errs.push('saved '+saved);
await p.keyboard.press('Escape');await p.mouse.click(5,890);await p.waitForTimeout(100);
a=await f4();await drag(R.cx+20,R.cy+20,R.cx+20,R.cy-20,false);z=await f4();mv=dot(sub(z.c,a.c),a.v);console.log('scroll flipped fastest: moved',mv.toFixed(2));if(Math.abs(mv-80)>0.5)errs.push('scroll flip/fastest: '+mv);
// 3. Shift, the cursor zones.
await p.keyboard.down('Shift');await p.mouse.move(R.cx+10,R.cy+10);await p.waitForTimeout(150);const zc=await p.evaluate(()=>document.querySelector('[data-vt-zone]')?.getAttribute('data-vt-zone'));
await p.mouse.move(R.l+R.w-10,R.cy);await p.waitForTimeout(150);const zp=await p.evaluate(()=>document.querySelector('[data-vt-zone]')?.getAttribute('data-vt-zone'));
const rs=await p.evaluate(()=>{const e=document.getElementById('vt-reset');return e&&getComputedStyle(e).display!=='none'?e.getBoundingClientRect().toJSON():null});
await p.keyboard.up('Shift');console.log('zones',zc,zp,'reset shown',!!rs);if(zc!=='c'||zp!=='p')errs.push('zones '+zc+zp);if(!rs)errs.push('reset not shown with Shift');
else if(!(rs.left<R.l+60&&rs.bottom>R.t+R.h-90))errs.push('reset not bottom-left '+JSON.stringify(rs));
// 4. Shift + drag in the middle with the view centred off the crosshair: it turns about the tile's centre point.
await p.evaluate(()=>{const r=window.__tvms[2].getTileModel().render;const R=[r.u.y*r.v.z-r.u.z*r.v.y,r.u.z*r.v.x-r.u.x*r.v.z,r.u.x*r.v.y-r.u.y*r.v.x];r.c=new r.c.constructor(r.c.x+R[0]*15,r.c.y+R[1]*15,r.c.z+R[2]*15);});
await p.waitForTimeout(250);a=await f4();cur=await drag(R.cx+10,R.cy+10,R.cx+60,R.cy+40,true);z=await f4();
console.log('tumble: turned',!near(a.v,z.v),'centre kept',near(a.c,z.c,0.01),'cursor',cur);if(near(a.v,z.v)||!near(a.c,z.c,0.01))errs.push('tumble about the tile centre failed');if(!cur.startsWith('url('))errs.push('tumble cursor');
// 5. Shift + drag near the edge, clockwise: same plane, the picture turns clockwise about the centre.
const X=await p.evaluate(()=>{const tr=window.__tvms[2].getTileModel().render.getImageData().getTransformation();const o=new window.vendor.app.viewer.Point();tr.convertViewportToPatient(300,200,o);return [o.x,o.y,o.z]});
a=await f4();cur=await drag(R.l+R.w-15,R.cy,R.l+R.w-15,R.cy+90,true);z=await f4();
const ang=await p.evaluate((X)=>{const V=window.vendor.app.viewer,tr=window.__tvms[2].getTileModel().render.getImageData().getTransformation();const o=new V.Point();tr.convertPatientToViewport(new V.Point(...X),o);return Math.atan2(o.y-200,o.x-200)*180/Math.PI},X);
const mang=Math.atan2(90,R.w/2-15)*180/Math.PI;
console.log('turn: same plane',near(a.v.map(Math.abs),z.v.map(Math.abs)),'up turned',!near(a.u,z.u),'centre kept',near(a.c,z.c,0.01),'picture turned',ang.toFixed(1),'mouse went',mang.toFixed(1),'cursor',cur);
if(!near(a.v.map(Math.abs),z.v.map(Math.abs))||near(a.u,z.u)||!near(a.c,z.c,0.01)||Math.abs(ang-mang)>2)errs.push('turn failed');if(!cur.startsWith('url('))errs.push('turn cursor');
// 5b. Fast scroll stops at the end of the scan (here a ball 70 mm round the origin).
await p.evaluate(()=>{const tr=window.__tvms[2].getTileModel().render.getImageData().getTransformation();Object.getPrototypeOf(tr).isVolumePoint=(P)=>Math.hypot(P.x,P.y,P.z)<70;});
const zb=Math.hypot(...(await f4()).c);await drag(R.cx+20,R.cy+150,R.cx+20,R.cy-150,false);z=await f4();const zr=Math.hypot(...z.c);console.log('scroll at the end of the scan: centre from',zb.toFixed(1),'to',zr.toFixed(1),'mm');if(!(zr<=Math.max(zb,70)+0.01))errs.push('scroll went past the scan: '+zr);
// 5c. The scroll bar (shown once the scan's extent is known): a press near its bottom end, then dragging the knob to the top.
await p.waitForTimeout(300);
const bb=await p.evaluate(()=>{const e=document.querySelector('.TileView_IV[data-vt-tumble] > .vt-obar');return e&&getComputedStyle(e).display!=='none'?e.getBoundingClientRect().toJSON():null});
console.log('scroll bar',bb?'shown':'missing');if(!bb)errs.push('no scroll bar');
if(bb){const at=()=>f4().then(z=>dot(z.c,z.v));
  // the menu's way is flipped (as wheel down): the bar's bottom is the -n end
  await p.mouse.move(bb.x+bb.width/2,bb.y+bb.height-1);await p.mouse.down();await p.mouse.up();await p.waitForTimeout(300);const k1=await at();
  const th=await p.evaluate(()=>document.querySelector('.vt-obar > i').getBoundingClientRect().toJSON());
  await p.mouse.move(th.x+th.width/2,th.y+th.height/2);await p.mouse.down();await p.mouse.move(th.x+th.width/2,bb.y+2,{steps:6});await p.mouse.up();await p.waitForTimeout(300);const k2=await at();
  const z=await f4(),r=Math.hypot(...z.c);console.log('bar: press at bottom',k1.toFixed(1),'knob dragged to top',k2.toFixed(1),'centre from origin',r.toFixed(1));
  if(!(k1<k2-40)||r>70.01)errs.push('scroll bar did not move the plane end to end: '+k1+' '+k2);}
await p.evaluate(()=>{const tr=window.__tvms[2].getTileModel().render.getImageData().getTransformation();delete Object.getPrototypeOf(tr).isVolumePoint;});
// 6. Reset: the viewer's own reset for each of the four, then planes back (fourth on its picked plane, crosshair where it opened).
await p.evaluate(()=>localStorage.setItem('vt-mpr-split',JSON.stringify({x:0.3,y:0.7})));await p.keyboard.down('Shift');await p.mouse.move(R.cx,R.cy);await p.waitForTimeout(150);await p.click('#vt-reset');await p.keyboard.up('Shift');await p.waitForTimeout(500);
const rr=await p.evaluate(()=>JSON.stringify(window.__resets));const ol=await p.evaluate(()=>document.querySelectorAll('[data-act="orotate"]').length);
console.log('reset: viewer resets',rr,'oblique lines',ol);
if(rr!=='[[777,3,0],[777,3,1],[777,3,2],[777,3,3]]')errs.push('reset calls '+rr);if(ol)errs.push('fourth not back on its plane');
const sp=await p.evaluate(()=>localStorage.getItem('vt-mpr-split'));console.log('reset: pane sizes',sp);if(sp!=='{"x":0.5,"y":0.5}')errs.push('split not reset: '+sp);
console.log(errs.length?'FAIL\n'+errs.join('\n'):'ok');await b.close();process.exit(errs.length?1:0)})();
