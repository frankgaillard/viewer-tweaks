// After a study is closed the viewer greys out its toolbar: study search,
// Back (only with an earlier study) and History come back on, nothing else;
// not while a study loads; with a study open the viewer decides; with the
// script off nothing is changed.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1000,height:600}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(path.join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
await p.goto('file://'+__dirname+'/mock.html');
await p.evaluate(()=>{window.__valid=true;window.__closed=false;window.__twi='2';const v=window.vendor.app.viewer;v.StudyContext={isCurrentStudyValid:()=>window.__valid};v.LayoutManager={instance:{get isStudyClosed(){return window.__closed;}}};v.DCMKeys={TIME_WARP_INDEX:'twi'};v.DCM={getValue:(k)=>k==='twi'?window.__twi:null};
document.body.classList.add('Root_IV');const t=document.createElement('div');t.id='Base0_TB_LM';
t.innerHTML='<div id="Lm_ToolBar">'+['Lm_Back','Lm_History','Lm_Forward','Lm_Search_Studies','Lm_OpenReport','Lm_Close','Lm_OpenSettings'].map((i)=>'<button id="'+i+'" class="btn_IV">'+i.slice(3,5)+'</button>').join('')+'</div>';document.body.prepend(t);});
await p.addScriptTag({content:src});await p.waitForTimeout(600);
const grey=(ids)=>p.evaluate((ids)=>ids.forEach((i)=>{const b=document.getElementById(i);b.disabled=true;b.classList.add('disabled');}),ids);
const st=()=>p.evaluate(()=>Object.fromEntries(['Lm_Back','Lm_History','Lm_Forward','Lm_Search_Studies','Lm_OpenReport','Lm_Close'].map((i)=>{const b=document.getElementById(i);return [i.slice(3),b.disabled||b.classList.contains('disabled')?'off':'on'];})));
const ALL=['Lm_Back','Lm_History','Lm_Forward','Lm_Search_Studies','Lm_OpenReport','Lm_Close'];
// A study open: the viewer's own greying stands.
await grey(['Lm_Search_Studies','Lm_Forward']);await p.waitForTimeout(700);const open=await st();console.log('study open',JSON.stringify(open));
if(open.Search_Studies!=='off'||open.Forward!=='off')errs.push('with a study open the viewer decides');
// A new study loading (not valid yet, not closed): nothing comes on.
await p.evaluate(()=>{window.__valid=false;});await grey(ALL);await p.waitForTimeout(700);const load=await st();console.log('loading',JSON.stringify(load));
if(Object.values(load).some((x)=>x!=='off'))errs.push('nothing should come on while a study loads');
// Study closed: the viewer greys nearly everything.
await p.evaluate(()=>{window.__closed=true;});await grey(ALL);await p.waitForTimeout(700);const shut=await st();console.log('closed',JSON.stringify(shut));
if(shut.Search_Studies!=='on'||shut.Back!=='on'||shut.History!=='on')errs.push('search, back and history should come back on after a close');
if(shut.Forward!=='off'||shut.OpenReport!=='off'||shut.Close!=='off')errs.push('other buttons must stay as the viewer set them');
// Closed with no earlier study: Back stays off, search and history on.
await p.evaluate(()=>{window.__twi='0';});await grey(ALL);await p.waitForTimeout(700);const first=await st();console.log('closed, no earlier study',JSON.stringify(first));
if(first.Back!=='off'||first.Search_Studies!=='on'||first.History!=='on')errs.push('back should stay off with nothing to go back to');
// The next study opens: the viewer's own greying stands again.
await p.evaluate(()=>{window.__closed=false;window.__valid=true;});await grey(['Lm_Search_Studies']);await p.waitForTimeout(700);const again=await st();console.log('next study',JSON.stringify(again));
if(again.Search_Studies!=='off')errs.push('once a study is open again the viewer decides');
// Script off (avocado menu master switch via stored prefs): nothing changed.
await p.evaluate(()=>{localStorage.setItem('vt-prefs',JSON.stringify({on:false}));});await p.reload();
await p.evaluate(()=>{window.__valid=false;const v=window.vendor.app.viewer;v.StudyContext={isCurrentStudyValid:()=>false};v.LayoutManager={instance:{isStudyClosed:true}};document.body.classList.add('Root_IV');const t=document.createElement('div');t.id='Base0_TB_LM';t.innerHTML='<div id="Lm_ToolBar"><button id="Lm_Search_Studies" class="btn_IV disabled" disabled>S</button></div>';document.body.prepend(t);});
await p.addScriptTag({content:src});await p.waitForTimeout(700);
const off=await p.evaluate(()=>document.getElementById('Lm_Search_Studies').disabled);console.log('script off, search still greyed',off);
if(!off)errs.push('with the script off nothing should change');
console.log(errs.length?'FAIL':'PASS','errors',errs);await b.close();if(errs.length)process.exit(1);})();
