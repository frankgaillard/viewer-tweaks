// The patient's name and the study date: 1.3 times the normal text size
// and fully bright in every state; the rest of the image text still dims
// and shrinks with Understated text; nothing changes with the avocado off
// or nothing ticked. Uses made-up field values only.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(path.join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
await p.goto('file://'+__dirname+'/mock.html');
await p.evaluate(()=>{document.body.classList.add('Root_IV');const t=document.createElement('div');t.id='Base0_TB_LM';t.innerHTML='<div id="Lm_ToolBar"><button id="Lm_OpenSettings" class="btn_IV">S</button></div>';document.body.prepend(t);
 const hide=document.createElement('style');hide.textContent='input[type=checkbox]{display:none!important} .vtx [data-value]::before{content:attr(data-value)}';document.head.appendChild(hide);
 const fv=document.createElement('div');fv.id='FrameView9_IV';fv.className='vtx';fv.style.cssText='position:absolute;left:0;top:300px;width:400px;height:300px';
 fv.innerHTML='<div class="Slider_Container_IV" style="position:absolute;right:0;top:0;width:20px;height:300px"></div><div id="FrameView9_IV_Tile0" class="TileView_IV" style="position:absolute;inset:0;font-size:12px">'+
 '<div class="Layer_TO_IV" style="font-size:14px">'+
 '<div class="TLRegion_TO_IV" style="position:absolute;left:5px;top:20px"><div class="Line_TO_IV" id="ln-name"><span class="lab" id="lab-name">Name: </span><span id="v-name" data-sourcetype="patientFullName_DB" data-value="TEST, TEST"></span></div>'+
 '<div class="Line_TO_IV" id="ln-ser"><span id="v-ser" data-sourcetype="standardSeriesDescription" data-value="AX T1"></span></div></div>'+
 '<div class="TRRegion_TO_IV" style="position:absolute;right:30px;top:20px"><div class="Line_TO_IV" id="ln-date"><span id="v-date" data-sourcetype="date" data-value="2020-01-01"></span> <span id="v-time" data-sourcetype="time" data-value="10:00"></span></div></div>'+
 '<div class="BLRegion_TO_IV" style="position:absolute;left:5px;bottom:5px"><div class="Line_TO_IV" id="ln-ww"><span id="v-ww" data-sourcetype="windowWidth" data-value="400"></span></div></div>'+
 '</div></div>';document.body.appendChild(fv);});
// (the sequence description understated, as before it could be kept clear: tests/keep.js covers keeping)
await p.evaluate(()=>localStorage.setItem("vt-prefs",JSON.stringify({keep:{series:false}})));await p.addScriptTag({content:src});await p.waitForTimeout(1300);
const st=()=>p.evaluate(()=>{const eff=(el)=>{let o=1;for(let e=el;e&&e.nodeType===1;e=e.parentElement)o*=+getComputedStyle(e).opacity;return Math.round(o*100)/100;};
 const sc=(el)=>{let k=1;for(let e=el;e&&e.nodeType===1;e=e.parentElement){const v=getComputedStyle(e).scale;if(v&&v!=='none')k*=parseFloat(v);}return k;};
 const g=(id)=>{const e=document.getElementById(id);return {fs:Math.round(parseFloat(getComputedStyle(e).fontSize)*sc(e)*100)/100,op:eff(e),c:getComputedStyle(e).color};};
 return {name:g('v-name'),date:g('v-date'),label:g('lab-name'),time:g('v-time'),ser:g('v-ser'),ww:g('v-ww'),tile:parseFloat(getComputedStyle(document.getElementById('FrameView9_IV_Tile0')).fontSize),layer:parseFloat(getComputedStyle(document.querySelector('#FrameView9_IV_Tile0 > .Layer_TO_IV')).fontSize)};});
const menu=async(k)=>{if(!await p.evaluate(()=>!!document.querySelector('#vt-prefs.vt-open')))await p.click('#vt-skin-more');for(const x of k)await p.click(`#vt-prefs label:has(input[data-k="${x}"])`);await p.keyboard.press('Escape');if(await p.evaluate(()=>!!document.querySelector('#vt-prefs.vt-open')))await p.click('#vt-skin-more');await p.waitForTimeout(450);};
const fails=[];const near=(a,b)=>Math.abs(a-b)<0.3;
const expect=(name,s,{idfs,idop,otherop,otherfs,bright=true})=>{console.log(name,JSON.stringify(s));
 for(const k of ['name','date']){if(!near(s[k].fs,idfs))fails.push(`${name}: ${k} size ${s[k].fs} want ${idfs}`);if(s[k].op!==idop)fails.push(`${name}: ${k} opacity ${s[k].op} want ${idop}`);
  if(bright&&s[k].c!=='rgb(244, 247, 251)')fails.push(`${name}: ${k} colour ${s[k].c}`);if(!bright&&s[k].c==='rgb(244, 247, 251)')fails.push(`${name}: ${k} still bright`);}
 for(const k of ['label','time','ser','ww']){if(s[k].op!==otherop)fails.push(`${name}: ${k} opacity ${s[k].op} want ${otherop}`);if(otherfs&&!near(s[k].fs,otherfs))fails.push(`${name}: ${k} size ${s[k].fs} want ${otherfs}`);}};
// Understated on, mouse away: the rest small (82% of the tile's 12px) and dim; name and date 1.3 x 12px, bright.
expect('quiet',await st(),{idfs:15.6,idop:1,otherop:0.45,otherfs:9.84});
// Mouse on the top-right block: that block grows smoothly to full size and brightness
// (name and date with it, by the same 1.22 as the block under the flag); the others stay small.
{const r=await p.evaluate(()=>{const b=document.querySelector('#FrameView9_IV_Tile0 .TRRegion_TO_IV').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2];});
 await p.mouse.move(r[0],r[1]);await p.waitForTimeout(60);
 {const s=await st();console.log('growing',JSON.stringify(s.time));if(!(s.time.fs>9.9&&s.time.fs<12))fails.push('TR did not grow gradually: '+s.time.fs);}
 await p.waitForTimeout(300);
 const s=await st();console.log('near TR',JSON.stringify(s));
 if(!near(s.time.fs,12)||s.time.op!==1)fails.push('near TR: time '+JSON.stringify(s.time));
 if(!near(s.date.fs,19.02)||s.date.op!==1)fails.push('near TR: date '+JSON.stringify(s.date));
 if(!near(s.ser.fs,9.84)||s.ser.op!==0.45)fails.push('near TR: TL text grew '+JSON.stringify(s.ser));
 if(!near(s.name.fs,15.6))fails.push('near TR: name '+JSON.stringify(s.name));
 // 30 px away: part way.
 await p.mouse.move(r[0],r[1]+45);await p.waitForTimeout(300);const h=await st();console.log('30px',JSON.stringify(h.time));
 if(!(h.time.op>0.45&&h.time.op<1))fails.push('not part way at a distance: '+JSON.stringify(h.time));}
// Stack slider open: the left text fades, except the name (and the Page line).
await p.mouse.move(390,450);await p.waitForTimeout(250);
{const s=await st();console.log('slider',JSON.stringify(s));if(s.name.op!==1)fails.push('slider: name faded');if(s.ser.op!==0)fails.push('slider: series line not faded '+s.ser.op);if(s.label.op!==0)fails.push('slider: name label not faded '+s.label.op);if(s.ww.op!==0)fails.push('slider: BL line not faded');}
await p.mouse.move(100,100);await p.waitForTimeout(300);
// Understated off: everything full size and bright; name and date still 1.3x.
await menu(['quiet']);
expect('loud',await st(),{idfs:15.6,idop:1,otherop:1,otherfs:12});
await p.mouse.move(390,450);await p.waitForTimeout(250);
{const s=await st();console.log('loud slider',JSON.stringify(s));if(s.name.op!==1||s.ser.op!==0||s.ww.op!==0||s.label.op!==0)fails.push('loud slider fade wrong');}
await p.mouse.move(100,100);
await menu(['quiet']);
// New look unticked (script still on): the viewer's own text size (14px here); name and date 1.3 x that.
await menu(['skin']);
expect('no look',await st(),{idfs:18.2,idop:1,otherop:1,otherfs:14});
// Avocado off: all as the viewer has it.
await p.click('#vt-skin-btn');await p.waitForTimeout(250);
expect('off',await st(),{idfs:14,idop:1,otherop:1,otherfs:14,bright:false});
await p.click('#vt-skin-btn');await p.waitForTimeout(250);
expect('back on',await st(),{idfs:18.2,idop:1,otherop:1,otherfs:14});
// Nothing ticked: the avocado does nothing, and neither does this.
await menu(['mpr','icons']);
expect('none ticked',await st(),{idfs:14,idop:1,otherop:1,otherfs:14,bright:false});
console.log(fails.length?'FAIL '+JSON.stringify(fails):'PASS','errors',JSON.stringify(errs));await b.close();if(fails.length||errs.length)process.exit(1);})();
