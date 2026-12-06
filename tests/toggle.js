const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('file://'+__dirname+'/mock.html');await p.addScriptTag({content:fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8')});await p.waitForTimeout(400);
const H=await p.evaluate(()=>{const e=[...document.querySelectorAll('[data-act="rotate"]')].find(e=>e.dataset.tile==='Axial');return (e=>{if(e.getPointAtLength){const s=e.ownerSVGElement,q=e.getPointAtLength(Math.min(15,e.getTotalLength()/2)),pt=s.createSVGPoint();pt.x=q.x;pt.y=q.y;const o=pt.matrixTransform(s.getScreenCTM());return [o.x,o.y]}const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})(e)});
await p.mouse.move(H[0],H[1]);await p.mouse.down();await p.mouse.move(H[0]+10,H[1]+60,{steps:5});await p.mouse.up();await p.waitForTimeout(200);
const n=()=>p.evaluate(()=>window.__tvms.map(t=>{const r=t.getTileModel().render;return [r.v.x,r.v.y,r.v.z].map(x=>+x.toFixed(3)).join(',')}).join(' / '));
console.log('rotated',await n());await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(300);
console.log('after off',await n(),'svgs',await p.evaluate(()=>document.querySelectorAll('.vt-mpr-svg').length),'bars',await p.evaluate(()=>[...document.querySelectorAll('.Horizontal_LC_IV')].map(e=>getComputedStyle(e).display).join()));
// off: a double-click in a tile is the viewer's own (the script does not switch views)
await p.evaluate(()=>{window.__sw=0;window.vendor.app.viewer.Action3d={switchTo3D:()=>{window.__sw++}}});
const tc=await p.evaluate(()=>{const r=document.querySelector('.TileView_IV').getBoundingClientRect();return [r.left+r.width/2+30,r.top+r.height/2+30]});
await p.mouse.dblclick(tc[0],tc[1]);await p.waitForTimeout(300);const swOff=await p.evaluate(()=>window.__sw);console.log('double-click while off: script switches',swOff);if(swOff)errs.push('double-click handled while off');
await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(300);console.log('back on svgs',await p.evaluate(()=>document.querySelectorAll('.vt-mpr-svg').length));
await p.mouse.move(5,5);await p.waitForTimeout(700);await p.mouse.dblclick(tc[0],tc[1]);await p.waitForTimeout(300);const swOn=await p.evaluate(()=>window.__sw);console.log('double-click while on: script switches',swOn);if(!swOn)errs.push('double-click not handled while on');
console.log('errors',errs);await b.close();if(errs.length)process.exitCode=1;})();
