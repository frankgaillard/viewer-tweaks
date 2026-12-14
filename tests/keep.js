// Kept clear (under Understated text): the ticked pieces of image text stay
// full size and bright while the rest is small and dim; name, study date,
// age and sequence description at first; groups by field name (raw tags by
// prefix); a field in no group is understated. Made-up values only.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(path.join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
await p.goto('file://'+__dirname+'/mock.html');
await p.evaluate(()=>{document.body.classList.add('Root_IV');const t=document.createElement('div');t.id='Base0_TB_LM';t.innerHTML='<div id="Lm_ToolBar"><button id="Lm_OpenSettings" class="btn_IV">S</button></div>';document.body.prepend(t);
 const hide=document.createElement('style');hide.textContent='input[type=checkbox]{display:none!important} .vtx [data-value]::before{content:attr(data-value)}';document.head.appendChild(hide);
 const fv=document.createElement('div');fv.id='FrameView9_IV';fv.className='vtx';fv.style.cssText='position:absolute;left:0;top:300px;width:500px;height:400px';
 const L=(id,inner)=>`<div class="Line_TO_IV" id="ln-${id}">${inner}</div>`,V=(id,f,v)=>`<span id="v-${id}" data-sourcetype="${f}" data-value="${v}"></span>`;
 fv.innerHTML='<div class="Slider_Container_IV" style="position:absolute;right:0;top:0;width:20px;height:400px"></div><div id="FrameView9_IV_Tile0" class="TileView_IV" style="position:absolute;inset:0;font-size:12px">'+
 '<div class="Layer_TO_IV" style="font-size:14px">'+
 '<div class="TLRegion_TO_IV" style="position:absolute;left:5px;top:20px">'+L('name',V('name','patientFullName_DB','TEST, TEST'))+L('age','<span id="lab-age">Age: </span>'+V('age','patientAge','40Y'))+L('ser',V('ser','standardSeriesDescription','AX T1'))+L('odd',V('odd','someOtherField','X'))+L('rser',V('rser','DICOMTAG_0008_103E','AX T1'))+L('priv',V('priv','DICOMTAG_0051_100f','X'))+L('fov',V('fov','DisplayFieldOfViewWidthCMs','24'))+'</div>'+
 '<div class="TRRegion_TO_IV" style="position:absolute;right:30px;top:20px">'+L('date',V('date','date','2020-01-01')+' '+V('time','time','10:00'))+'</div>'+
 '<div class="LCRegion_TO_IV" style="position:absolute;left:5px;top:190px">'+L('or',V('or','patientOrientationLeft','R'))+'</div>'+
 '<div class="BRRegion_TO_IV" style="position:absolute;right:30px;bottom:5px">'+L('tr','<span id="lab-tr">TR: </span>'+V('tr','repetitionTime','500'))+L('raw',V('raw','DICOMTAG_0018_0087','3'))+'</div>'+
 '<div class="BLRegion_TO_IV" style="position:absolute;left:5px;bottom:5px">'+L('ww',V('ww','windowWidth','400'))+'</div>'+
 '</div></div>';document.body.appendChild(fv);});
await p.addScriptTag({content:src});await p.waitForTimeout(1300);
const IDS=['name','age','lab-age','ser','rser','priv','fov','odd','date','time','or','tr','lab-tr','raw','ww'];
const st=()=>p.evaluate((IDS)=>{const eff=(el)=>{let o=1;for(let e=el;e&&e.nodeType===1;e=e.parentElement)o*=+getComputedStyle(e).opacity;return Math.round(o*100)/100;};
 const sc=(el)=>{let k=1;for(let e=el;e&&e.nodeType===1;e=e.parentElement){const v=getComputedStyle(e).scale;if(v&&v!=='none')k*=parseFloat(v);}return k;};
 const o={};for(const id of IDS){const e=document.getElementById(id.startsWith('lab-')?id:'v-'+id);o[id]={fs:Math.round(parseFloat(getComputedStyle(e).fontSize)*sc(e)*100)/100,op:eff(e)};}return o;},IDS);
const fails=[];const near=(a,b)=>Math.abs(a-b)<0.3;
const want=(name,s,kept,{big=['name','date'],keptfs=12,dimfs=9.84,dimop=0.45}={})=>{console.log(name,JSON.stringify(s));
 for(const id of IDS){if(big.includes(id))continue;const k=kept.includes(id);
  if(k&&(!near(s[id].fs,keptfs)||s[id].op!==1))fails.push(`${name}: ${id} should be kept ${JSON.stringify(s[id])}`);
  if(!k&&(!near(s[id].fs,dimfs)||s[id].op!==dimop))fails.push(`${name}: ${id} should be understated ${JSON.stringify(s[id])}`);}
 for(const id of big)if(!near(s[id].fs,15.6)||s[id].op!==1)fails.push(`${name}: ${id} should be larger ${JSON.stringify(s[id])}`);};
const openMenu=async()=>{if(!await p.evaluate(()=>!!document.querySelector('#vt-prefs.vt-open')))await p.click('#vt-skin-more');await p.waitForTimeout(150);};
const closeMenu=async()=>{if(await p.evaluate(()=>!!document.querySelector('#vt-prefs.vt-open')))await p.click('#vt-skin-more');await p.waitForTimeout(450);};
const keep=async(ks)=>{await openMenu();if(await p.evaluate(()=>document.querySelector('#vt-prefs .vt-kbtn').getAttribute('aria-expanded')!=='true'))await p.click('#vt-prefs .vt-kbtn');for(const k of ks)await p.click(`#vt-prefs label:has(input[data-keep="${k}"])`);await closeMenu();};
// At first: name and date larger; age (with its label) and the sequence description kept; the rest understated.
want('first',await st(),['age','lab-age','ser','rser']);
// The fold-out: closed at first, "4 of 10", opens and closes; greyed with Understated text off.
await openMenu();
let m=await p.evaluate(()=>{const b=document.querySelector('#vt-prefs .vt-kbtn'),l=document.querySelector('#vt-prefs .vt-klist');return {exp:b.getAttribute('aria-expanded'),shown:l.offsetHeight>0,n:b.querySelector('.vt-kn').textContent,rows:l.querySelectorAll('label').length,after:b.previousElementSibling&&!!b.previousElementSibling.querySelector('input[data-k="quiet"]')}});
if(m.exp!=='false'||m.shown||m.n!=='4 of 10'||m.rows!==10||!m.after)fails.push('fold-out at first '+JSON.stringify(m));
await p.click('#vt-prefs .vt-kbtn');
m=await p.evaluate(()=>{const l=document.querySelector('#vt-prefs .vt-klist');return {shown:l.offsetHeight>0,ticked:[...l.querySelectorAll('input:checked')].map(i=>i.dataset.keep).join(),boxes:[...l.querySelectorAll('.vt-cb')].map(b=>Math.round(b.getBoundingClientRect().width)).join(),inView:document.getElementById('vt-prefs').getBoundingClientRect().bottom<=innerHeight}});
if(!m.shown||m.ticked!=='name,date,age,series'||!/^16(,16){9}$/.test(m.boxes)||!m.inView)fails.push('fold-out open '+JSON.stringify(m));
await p.click('#vt-prefs label:has(input[data-k="quiet"])');await p.waitForTimeout(100);
m=await p.evaluate(()=>({dis:[...document.querySelectorAll('#vt-prefs input[data-keep]')].every(i=>i.disabled),grey:document.querySelector('#vt-prefs .vt-klist').classList.contains('vt-dis')}));
if(!m.dis||!m.grey)fails.push('not greyed with Understated text off '+JSON.stringify(m));
// Understated off: everything full size and bright, name and date still larger.
await closeMenu();want('loud',await st(),IDS,{});
await openMenu();await p.click('#vt-prefs label:has(input[data-k="quiet"])');await closeMenu();
// Technical parameters: the TR line (label too) and a raw acquisition tag kept; age off; window on.
await keep(['tech','age','window']);
want('tech+window, no age',await st(),['ser','rser','tr','lab-tr','raw','ww','priv','fov']);
// Kept text stays at the normal size while its block grows near the mouse.
{const r=await p.evaluate(()=>{const b=document.querySelector('#FrameView9_IV_Tile0 .BRRegion_TO_IV').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2];});
 await p.mouse.move(r[0],r[1]);await p.waitForTimeout(400);const s=await st();console.log('near BR',JSON.stringify(s.tr));
 if(!near(s.tr.fs,12)||s.tr.op!==1)fails.push('kept text changed size as its block grew '+JSON.stringify(s.tr));
 await p.mouse.move(100,100);await p.waitForTimeout(400);}
// Slider open: the left text fades except the kept lines and the name.
await p.mouse.move(490,500);await p.waitForTimeout(300);
{const s=await st();console.log('slider',JSON.stringify(s));if(s.ser.op!==1||s.name.op!==1)fails.push('slider: kept line faded');if(s.age.op!==0||s.ww.op!==1)fails.push('slider: age should fade, kept window line not '+JSON.stringify([s.age,s.ww]));}
await p.mouse.move(100,100);await p.waitForTimeout(300);
// Name unticked: understated like the rest, no longer larger; never faded out with the slider open.
await keep(['name']);
{const s=await st();console.log('no name',JSON.stringify(s.name));if(!near(s.name.fs,9.84)||s.name.op!==0.45)fails.push('name unticked but not understated '+JSON.stringify(s.name));}
await p.mouse.move(490,500);await p.waitForTimeout(300);
{const s=await st();if(s.name.op===0)fails.push('unticked name faded out with the slider open');}
await p.mouse.move(100,100);await p.waitForTimeout(300);
// Sequence description off with Other study details on: its raw tag stays understated (no prefix overlap).
await keep(['series','study']);
{const s=await st();console.log('study, no series',JSON.stringify([s.rser,s.time]));if(s.rser.op!==0.45)fails.push('raw series tag kept by the study prefix '+JSON.stringify(s.rser));if(s.time.op!==1)fails.push('time not kept with study details '+JSON.stringify(s.time));}
await keep(['series','study']);
// Remembered across a reload.
const stored=await p.evaluate(()=>JSON.parse(localStorage.getItem('vt-prefs')).keep);
if(!(stored.name===false&&stored.age===false&&stored.tech===true&&stored.window===true&&stored.series===true))fails.push('not stored '+JSON.stringify(stored));
// Avocado off: the viewer's own text, nothing kept or larger.
await p.click('#vt-skin-btn');await p.waitForTimeout(400);
{const s=await st();if(!IDS.every(id=>s[id].op===1&&near(s[id].fs,14)))fails.push('avocado off not plain '+JSON.stringify(s));}
console.log(fails.length?'FAIL '+JSON.stringify(fails):'PASS','errors',JSON.stringify(errs));await b.close();process.exit(fails.length||errs.length?1:0)})();
