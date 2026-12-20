// Avocado switch and its menu: the avocado turns the ticked features
// (new look, MPR tools) on or off together; with none ticked it does
// nothing and says so; choices are remembered across a reload.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(path.join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
const bar=()=>p.evaluate(()=>{document.body.classList.add('Root_IV');const t=document.createElement('div');t.id='Base0_TB_LM';t.innerHTML='<div id="Lm_ToolBar"><button id="Lm_OpenSettings" class="btn_IV">S</button><button id="Lm_Close" class="btn_IV">X</button></div>';document.body.prepend(t);window.__tb=0;const hide=document.createElement('style');hide.textContent='input[type=checkbox]{display:none!important}';document.head.appendChild(hide);t.addEventListener('click',()=>window.__tb++);});
await p.goto('file://'+__dirname+'/mock.html');await bar();
await p.addScriptTag({content:src});await p.waitForTimeout(1300);
const st=()=>p.evaluate(()=>({skin:getComputedStyle(document.body).backgroundColor==='rgb(10, 14, 19)',svgs:document.querySelectorAll('.vt-mpr-svg').length,pressed:document.getElementById('vt-skin-btn')?.getAttribute('aria-pressed'),
last:document.getElementById('Lm_ToolBar').lastElementChild.id,menu:!!document.querySelector('#vt-prefs.vt-open'),toast:!!document.querySelector('#vt-toast.vt-open'),stored:localStorage.getItem('vt-prefs'),tb:window.__tb,closeHidden:getComputedStyle(document.getElementById('Lm_Close')).display==='none'}));
const fails=[];const check=(name,s,exp)=>{for(const k in exp)if(s[k]!==exp[k])fails.push(name+': '+k+'='+s[k]+' want '+exp[k]);console.log(name,JSON.stringify(s));};
// SR/PDF button: switched off for a study with no SR or PDF series, on when it has one.
const srb=()=>p.evaluate(()=>{const c=getComputedStyle(document.getElementById('Lm_OpenDicomSR_PDF'));return c.opacity+' '+c.pointerEvents;});
await p.evaluate(()=>{const b=document.createElement('button');b.id='Lm_OpenDicomSR_PDF';b.className='btn_IV';b.textContent='R';document.getElementById('Lm_ToolBar').prepend(b);
 const f=window.vendor=window.vendor||{};f.app=f.app||{};const v=f.app.viewer=f.app.viewer||{};window.__sc=v.StudyContext;v.StudyContext={currentStudy:{series:[{sopClassUid:'1.2.840.10008.5.1.4.1.1.2'}],nonImageSeries:[]}};});
await p.waitForTimeout(2000);{const r=await srb();console.log('sr early',r);if(r!=='1 auto')fails.push('SR button off too soon: '+r);}
await p.waitForTimeout(1600);{const r=await srb();console.log('sr none',r);if(r!=='0.35 none')fails.push('SR button not off without SR: '+r);}
await p.evaluate(()=>window.vendor.app.viewer.StudyContext.currentStudy.nonImageSeries.push({sopClassUid:'1.2.840.10008.5.1.4.1.1.88.67'}));
await p.waitForTimeout(1300);{const r=await srb();console.log('sr present',r);if(r!=='1 auto')fails.push('SR button off with SR: '+r);}
await p.evaluate(()=>{document.getElementById('Lm_OpenDicomSR_PDF').remove();window.vendor.app.viewer.StudyContext=window.__sc;});
check('start',await st(),{skin:true,svgs:3,pressed:'true',last:'vt-skin-more'});
await p.click('#vt-skin-btn');await p.waitForTimeout(300);check('avocado off',await st(),{skin:false,svgs:0,pressed:'false',tb:0});
await p.click('#vt-skin-btn');await p.waitForTimeout(300);check('avocado on',await st(),{skin:true,svgs:3,pressed:'true'});
await p.click('#vt-skin-more');await p.waitForTimeout(100);check('menu open',await st(),{menu:true,closeHidden:true});
const boxes=await p.evaluate(()=>[...document.querySelectorAll('#vt-prefs > label .vt-cb')].map(b=>{const r=b.getBoundingClientRect();return Math.round(r.width)+'x'+Math.round(r.height)+' '+getComputedStyle(b).backgroundColor}));console.log('boxes',boxes);
if(!(boxes.length===5&&boxes.every(x=>x.startsWith('16x16 rgb(91, 155, 255)'))))fails.push('boxes not drawn ticked: '+boxes);
{const q=()=>p.evaluate(()=>{const l=document.querySelector('.TileView_IV > .Layer_TO_IV');return {loud:document.documentElement.classList.contains('vt-loud'),op:l?getComputedStyle(l).opacity:'-',dis:document.querySelector('#vt-prefs input[data-k="quiet"]').disabled,on:JSON.parse(localStorage.getItem('vt-prefs')||'{}').on}});
let r=await q();console.log('quiet on',r);if(r.loud||r.dis)fails.push('quiet default: '+JSON.stringify(r));
await p.click('#vt-prefs label:has(input[data-k="quiet"])');await p.waitForTimeout(200);r=await q();console.log('quiet off',r);
if(!r.loud||(r.op!=='-'&&r.op!=='1'))fails.push('understated off: '+JSON.stringify(r));
await p.click('#vt-prefs label:has(input[data-k="quiet"])');await p.waitForTimeout(200);r=await q();if(r.loud)fails.push('understated back on: '+JSON.stringify(r));
await p.click('#vt-prefs label:has(input[data-k="skin"])');await p.waitForTimeout(200);r=await q();console.log('skin unticked',r);if(!r.dis)fails.push('quiet not greyed without new look');
await p.click('#vt-prefs label:has(input[data-k="skin"])');await p.waitForTimeout(200);r=await q();if(r.dis)fails.push('quiet still greyed');}
await p.click('#vt-prefs label:has(input[data-k="mpr"])');await p.waitForTimeout(300);check('mpr unticked',await st(),{skin:true,svgs:0,menu:true});
await p.mouse.click(450,600);await p.waitForTimeout(100);check('menu closed',await st(),{menu:false});
await p.click('#vt-skin-btn');await p.waitForTimeout(300);check('look only off',await st(),{skin:false,svgs:0});
await p.click('#vt-skin-btn');await p.waitForTimeout(300);check('look only on',await st(),{skin:true,svgs:0});
await p.click('#vt-skin-more');await p.click('#vt-prefs label:has(input[data-k="skin"])');await p.click('#vt-prefs label:has(input[data-k="icons"])');await p.click('#vt-prefs label:has(input[data-k="lock"])');await p.mouse.click(450,600);await p.waitForTimeout(300);
check('none ticked',await st(),{skin:false,svgs:0,closeHidden:false});
await p.click('#vt-skin-btn');await p.waitForTimeout(150);check('avocado with none',await st(),{skin:false,svgs:0,toast:true,menu:true});
await p.keyboard.press('Escape');await p.keyboard.press('Alt+Shift+KeyL');await p.waitForTimeout(300);check('Alt+Shift+L',await st(),{skin:true,svgs:0,pressed:'true'});
await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(400);check('Alt+Shift+M',await st(),{skin:true,svgs:3});
await p.click('#vt-skin-btn');await p.waitForTimeout(200);
await p.reload();await bar();await p.addScriptTag({content:src});await p.waitForTimeout(1300);check('after reload (off)',await st(),{skin:false,svgs:0,pressed:'false'});
console.log(fails.length?'FAIL':'PASS',fails,'errors',errs);await b.close();if(fails.length||errs.length)process.exit(1);})();
