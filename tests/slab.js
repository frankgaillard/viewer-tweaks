// The projection bar on a 2D stack: "Single slice" at rest; MIP, MinIP or
// Avg switch on the viewer's slab mode; the slab in slices; the viewer's
// own 2D / slab icon hidden while the bar is there.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:700,height:720}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('file://'+__dirname+'/slab.html');
await p.addScriptTag({content:fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8')});await p.waitForTimeout(500);
const st=()=>p.evaluate(()=>{const c=document.querySelector('.vt-four'),tm=window.__tm;const vis=(s)=>{const e=c&&c.querySelector(s);return !!e&&getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().width>1;};
  return {vt:tm.vt,n:tm.render.n,pm:tm.render.pm,th:c&&c.querySelector('.vt-th').value,on:c&&[...c.querySelectorAll('button.on')].map(x=>x.dataset.m).join(),single:vis('[data-m="One"]'),mpr:vis('[data-m="MPR"]'),icon:getComputedStyle(document.querySelector('.Vtype_FI_IV')).display,calls:window.__calls.join(' ')}});
const barMid=()=>p.evaluate(()=>{const e=document.querySelector('.vt-four').getBoundingClientRect();return [e.left+e.width/2,e.top+e.height/2]});
const btn=async(sel)=>{await p.mouse.move(...await barMid());await p.waitForTimeout(250);const r=await p.evaluate(s=>{const e=document.querySelector('.vt-four '+s).getBoundingClientRect();return [e.left+e.width/2,e.top+e.height/2]},sel);await p.mouse.click(...r);await p.waitForTimeout(250);};
await p.mouse.move(5,700);await p.waitForTimeout(300);
const a=await st();console.log('rest',JSON.stringify(a));
if(a.vt!==1||a.on!=='One'||!a.single||a.mpr||a.icon!=='none')errs.push('flat view should show "Single slice", no MPR, viewer icon hidden');
await btn('[data-m="AvIP"]');const v=await st();console.log('Avg',JSON.stringify(v));
if(v.vt!==4||v.n!==4||v.pm!==4||v.on!=='AvIP'||v.th!=='5 slices'||!/start:4:true/.test(v.calls)||!/p3d:true/.test(v.calls))errs.push('Avg should start slab mode at 5 slices on Avg');
await btn('[data-t="1"]');const u=await st();console.log('+',JSON.stringify(u));if(u.n!==6||u.th!=='7 slices')errs.push('+ 5 -> 7 slices failed');
await btn('[data-t="-1"]');await btn('[data-t="-1"]');const d=await st();console.log('- -',JSON.stringify(d));if(d.n!==3)errs.push('- - 7 -> 4 slices failed');
await btn('.vt-th');await p.keyboard.type('12');await p.keyboard.press('Enter');await p.waitForTimeout(250);const t=await st();console.log('typed 12',JSON.stringify(t));if(t.n!==11||t.th!=='12 slices')errs.push('typed 12 slices failed');
await btn('.vt-th');await p.keyboard.type('500');await p.keyboard.press('Enter');await p.waitForTimeout(250);const x=await st();if(x.n!==100)errs.push('cap at the viewer maximum failed ('+x.n+')');
await btn('[data-m="MinIP"]');const m=await st();console.log('MinIP',JSON.stringify(m));if(m.pm!==2||m.on!=='MinIP')errs.push('MinIP failed');
for(let i=0;i<14;i++)await btn('[data-t="-1"]');const lo=await st();if(lo.n!==1)errs.push('should stop at 2 slices ('+lo.n+')');
await btn('[data-m="One"]');const o=await st();console.log('single',JSON.stringify(o));if(o.vt!==1||o.on!=='One'||!/cancel:true/.test(o.calls))errs.push('Single slice should leave slab mode');
const gAt=async(x,y)=>{await p.mouse.move(x,y);await p.waitForTimeout(150);return p.evaluate(()=>{const f=document.querySelector('.vt-four');return {g:f.style.getPropertyValue('--g'),top:Math.round(f.getBoundingClientRect().top),tile:f.parentElement.className};});};
const gUp=await gAt(300,32),gIn=await gAt(300,90);console.log('bar above view',JSON.stringify(gUp),'inside',JSON.stringify(gIn));
if(gUp.g!=='0'||!(parseFloat(gIn.g)>0))errs.push('slab bar should open out only with the mouse inside its view');
const sl=()=>p.evaluate(()=>{const c=document.querySelector('.Slider_Container_IV');return {scale:getComputedStyle(c).scale,label:getComputedStyle(c.querySelector('.Slider_Label_IV')).opacity,thumbTop:Math.round(c.querySelector('.Slider_Thumb_IV').getBoundingClientRect().top),onTop:(()=>{const r=c.querySelector('.Slider_Thumb_IV').getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===c.querySelector('.Slider_Thumb_IV');})()};});
await p.mouse.move(650,30);await p.waitForTimeout(400);const s0=await sl();await p.mouse.move(38,330);await p.waitForTimeout(60);const sm=await sl();await p.waitForTimeout(340);const s1=await sl();console.log('slider rest',JSON.stringify(s0),'growing',JSON.stringify(sm),'hover',JSON.stringify(s1));
// Narrower only: the knob keeps its height as the slider grows, so it stays under the mouse.
if(s0.thumbTop!==s1.thumbTop||sm.thumbTop!==s1.thumbTop)errs.push('knob moved up or down as the slider grew: '+[s0.thumbTop,sm.thumbTop,s1.thumbTop]);
if(s0.scale!=='0.6 1'||s0.label!=='0'||s1.scale!=='1'||s1.label!=='1'||!(s0.thumbTop>200)||!s0.onTop||!s1.onTop)errs.push('slider should be small with its knob shown at rest, full size on hover');
console.log(errs.length?'FAIL':'PASS','errors',errs);await b.close();if(errs.length)process.exit(1);})();
