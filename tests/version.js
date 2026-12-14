// The avocado menu shows the script's version, the same as @version.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900},deviceScaleFactor:2});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
const want=(src.match(/@version\s+(\S+)/)||[])[1],konst=(src.match(/const VERSION = '([^']+)'/)||[])[1];
if(!want||want!==konst)errs.push('VERSION '+konst+' is not @version '+want);
await p.goto('file://'+__dirname+'/mock.html');await p.evaluate(()=>{document.body.classList.add('Root_IV');const t=document.createElement('div');t.id='Base0_TB_LM';t.innerHTML='<div id="Lm_ToolBar"><button id="Lm_OpenSettings" class="btn_IV">S</button><button id="Lm_Close" class="btn_IV">X</button></div>';document.body.prepend(t);});await p.addScriptTag({content:src});await p.waitForTimeout(600);
await p.click('#vt-skin-more');await p.waitForTimeout(300);
if(process.env.SHOT)await (await p.$('#vt-prefs')).screenshot({path:process.env.SHOT});
const r=await p.evaluate(()=>{const m=document.getElementById('vt-prefs'),h=m&&m.querySelector('.vt-h'),v=h&&h.querySelector('.vt-v');
  return {open:!!m&&m.classList.contains('vt-open'),v:v&&v.textContent,title:h&&h.firstChild.textContent,
    same:!!v&&Math.abs(v.getBoundingClientRect().top-h.firstChild.getBoundingClientRect().top)<3,inside:!!v&&v.getBoundingClientRect().right<=m.getBoundingClientRect().right}});
if(!r.open)errs.push('menu did not open');if(r.v!==want)errs.push('menu shows '+r.v+', want '+want);if(r.title!=='Viewer tweaks'||!r.same||!r.inside)errs.push('heading layout '+JSON.stringify(r));
console.log(errs.length?'FAIL\n'+errs.join('\n'):'ok');await b.close();process.exit(errs.length?1:0)})();
