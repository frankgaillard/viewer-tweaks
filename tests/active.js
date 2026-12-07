// MPR: the viewer's one active-view border, moved by its style to the view
// under the mouse, is marked (invisible) at once, not at the next scan; and
// the scale ruler (its own layer, marked when the viewer draws it) is hidden,
// while text lines with "cm" and other annotation layers stay.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('file://'+__dirname+'/mock.html');
await p.addScriptTag({content:fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8')});await p.waitForTimeout(600);
const r=await p.evaluate(async()=>{
  const out={};const f=document.querySelector('[data-vt-mprf]');out.marked=!!f;if(!f)return out;
  const tile=window.__tvms[0].getTileView().getTileViewportDiv(),t=tile.getBoundingClientRect();
  const a=document.createElement('div');a.className='ActiveTileLayer_IV';Object.assign(a.style,{position:'fixed',left:t.left+'px',top:t.top+'px',width:t.width+'px',height:t.height+'px'});document.body.appendChild(a);
  await new Promise(r=>setTimeout(r,250));out.first=a.classList.contains('vt-noactive');
  a.style.left='-2000px';await Promise.resolve();out.away=a.classList.contains('vt-noactive');
  a.style.left=t.left+'px';await Promise.resolve();out.back=a.classList.contains('vt-noactive');
  const lay=tile.querySelector('.Layer_TO_IV')||tile.appendChild(Object.assign(document.createElement('div'),{className:'Layer_TO_IV'}));
  const ln=document.createElement('div');ln.className='Line_TO_IV';ln.innerHTML='<span>5</span><span class="cm">cm</span>';lay.appendChild(ln);
  const ww=document.createElement('div');ww.className='Line_TO_IV';ww.innerHTML='<span>WW: 1</span>';lay.appendChild(ww);
  a.className='ActiveTileLayer_IV';await Promise.resolve();out.reset=a.classList.contains('vt-noactive');
  const a2=a.cloneNode();a2.classList.remove('vt-noactive');a.replaceWith(a2);await Promise.resolve();await Promise.resolve();out.replaced=a2.classList.contains('vt-noactive');
  const tb=document.createElement('div');tb.className='toast_msg_box bottom right';Object.assign(tb.style,{position:'absolute',right:'0',bottom:'0',width:'602px'});tb.innerHTML='<div class="toast_alert alert-info" style="width:502px;background:rgb(217,237,247)"><span>Loading test</span></div>';document.body.appendChild(tb);
  const q=tb.firstChild.getBoundingClientRect();out.toast=[Math.round(q.left+q.width/2-innerWidth/2),Math.round(q.top+q.height/2-innerHeight/2),getComputedStyle(tb.firstChild).backgroundColor].join(' ');tb.remove();
  const V=window.vendor.app.viewer;let drew=0;V.ScaleMarkerLayerView=class{constructor(d){this.layerEl=document.createElement('div');this.layerEl.className='Layer_AN_IV';d.appendChild(this.layerEl);}draw(){drew++;return 7;}};
  await new Promise(r=>setTimeout(r,250));const sm=new V.ScaleMarkerLayerView(tile);out.drawRet=sm.draw();out.drew=drew;
  const other=document.createElement('div');other.className='Layer_AN_IV';tile.appendChild(other);
  out.ruler=getComputedStyle(sm.layerEl).visibility;out.other=[ln,ww,other].map(e=>getComputedStyle(e).visibility).join('/');return out;});
console.log(JSON.stringify(r));
if(!r.marked)errs.push('no MPR frame marked');
if(!(r.first&&!r.away&&r.back&&r.reset&&r.replaced))errs.push('border not re-marked at once: '+JSON.stringify(r));
if(!/^-?[01] -?[01] rgb\(18, 25, 35\)$/.test(r.toast||''))errs.push('viewer message not centred as a dialog: '+r.toast);
if(r.ruler!=='hidden'||r.other!=='visible/visible/visible'||r.drawRet!==7||r.drew!==1)errs.push('ruler: '+r.ruler+' other '+r.other);
console.log(errs.length?'FAIL':'PASS','errors',errs);await b.close();if(errs.length)process.exitCode=1;})();
