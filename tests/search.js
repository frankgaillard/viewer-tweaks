// Study search window: the search page in its frame takes the dark style
// (header, filter boxes, rows, menu), and the frame is only shown once styled.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1000,height:800}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(path.join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
await p.goto('file://'+__dirname+'/mock.html');
await p.evaluate(()=>{document.body.classList.add('Root_IV');const t=document.createElement('div');t.id='Base0_TB_LM';t.innerHTML='<div id="Lm_ToolBar"><button id="Lm_OpenSettings" class="btn_IV">S</button></div>';document.body.prepend(t);const v=document.createElement('div');v.className='Report_View_IV';v.style.cssText='position:fixed;left:20px;top:20px;width:900px;height:600px';
v.innerHTML='<div class="Report_View_Title_IV">t</div><div class="Report_View_Container_IV" style="height:560px"><iframe class="Report_View_IFrame_IV" style="width:100%;height:100%"></iframe></div>';document.body.appendChild(v);
const d=v.querySelector('iframe').contentDocument;d.open();d.write('<html><head><style>.worklist-panel-header{background:rgb(56,148,107)}.itemRow{background:rgb(27,41,40)}input.qbe{background:rgb(18,29,28)}ul.dropdown-context{background:#fff}</style></head><body class="widget"><div class="worklist-panel"><div class="worklist-panel-header">h</div><div class="headerRow"><div class="headerCell"><div class="header-title"><span class="sort-link">c</span></div><input class="qbe qbe-control multiline-qbe"></div></div><div class="itemRow itemRowBg"><div class="itemCell"><span class="dataValue">r</span></div></div><div class="itemRow itemRowBg">r</div><div class="divStudyInfo">n</div></div><ul class="dropdown-menu dropdown-context" style="display:block"><li><a class="cmOpenViewer"><span>o</span></a></li><li class="divider"></li></ul></body></html>');d.close();});
await p.addScriptTag({content:src});await p.waitForTimeout(800);
const st=()=>p.evaluate(()=>{const f=document.querySelector('iframe.Report_View_IFrame_IV'),d=f.contentDocument,c=(s)=>getComputedStyle(d.querySelector(s));
return{ok:f.dataset.vtOk==='1',vis:getComputedStyle(f).visibility,hdr:c('.worklist-panel-header').backgroundColor,row:c('.itemRow').backgroundColor,qbe:c('input.qbe').backgroundColor+' '+c('input.qbe').borderTopColor,menu:c('ul.dropdown-context').backgroundColor+' '+c('ul.dropdown-context').borderTopLeftRadius,info:c('.divStudyInfo').backgroundColor};});
const a=await st();console.log('search',JSON.stringify(a));
if(!a.ok||a.vis!=='visible')errs.push('search frame should show once styled');
if(a.hdr!=='rgb(23, 32, 44)'||a.row!=='rgb(16, 22, 30)'||a.qbe!=='rgb(16, 22, 30) rgb(36, 48, 66)'||a.menu!=='rgba(18, 25, 35, 0.96) 12px'||a.info!=='rgb(23, 32, 44)')errs.push('search page should be navy, not green');
await p.click('#vt-skin-btn');await p.waitForTimeout(400);const off=true;
const o=await st();console.log('avocado off',off,JSON.stringify(o));
if(o.hdr!=='rgb(56, 148, 107)')errs.push('search page should go back to its own style with the avocado off');
console.log(errs.length?'FAIL':'PASS','errors',errs);await b.close();if(errs.length)process.exit(1);})();
