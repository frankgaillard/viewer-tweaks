// Save to PACS range: a stand-in export dialog on the axial view; the range
// shows on the other views, drags, and fills the dialog's own fields.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:900,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()!=='log')errs.push(m.text())});
await p.goto('file://'+__dirname+'/mock.html');
await p.evaluate(()=>{
  const V=window.vendor.app.viewer,fvm=V.MainViewModel.getInstance().getFrameViewModel(0);
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  for(const t of window.__tvms){t.getParentFrame=()=>fvm;const r=t.getTileModel().render;r.pm=3;r.th=1;
    // Slab positions: whole millimetres along the view's normal, within 100 mm.
    r.getSlabPosition=function(){return Math.round(dot(this.c,this.v))};
    r.getPatientPosBySlabPos=function(i){const k=i-this.getSlabPosition();return new V.Point(this.c.x+this.v.x*k,this.c.y+this.v.y*k,this.c.z+this.v.z*k)};
    r.getNearestSlabPosition=function(P){return Math.round(dot(P,this.v))};
    r.updateSlabPosition=function(i){const k=i-this.getSlabPosition();this.c=new V.Point(this.c.x+this.v.x*k,this.c.y+this.v.y*k,this.c.z+this.v.z*k);window.__calls.push('slab:'+i);return true};
    r.isValidSlabPosition=(i)=>Math.abs(i)<=100;
    r.getSlabInterval=()=>1;
    const tr=r.tr;r.getImageData=()=>({getTransformation:()=>tr,seriesData:{isPositionStacking:()=>true}});
    t.getTileModel=()=>({render:r,getImageData:()=>({imgInfo:{series:{description:'T1 MPRAGE'}}})});}
  V.ExportScope={Current:0,ThreeD:6};V.ExportType={Save:8};
  V.ExportDlg=class{constructor(){
    const mk=(tag,cls,parent)=>{const e=document.createElement(tag);if(cls)e.className=cls;parent.appendChild(e);return e};
    this.modalDiv=document.createElement('div');this.modalDiv.className='Modal_IV Modal_Background_IV';this.modalDiv.style.cssText='position:fixed;inset:0;z-index:1050;background:rgba(0,0,0,.5)';
    this.dlgDiv=mk('div','Dialog_IV',this.modalDiv);this.dlgDiv.style.cssText='position:absolute;left:420px;top:420px;width:300px;background:#123;color:#ccc';
    const hd=mk('div','header_Dialog_IV',this.dlgDiv),dd=mk('div','cell_Dialog_IV',hd);mk('button','header_DD_IV',mk('div','dropDown_DD_IV',dd)).parentNode.id='exportOptions_DD_IV';
    const body=mk('div','',this.dlgDiv),col=mk('div','',body);
    const row=()=>mk('div','row_Dialog_IV',col);
    this.editSliceCount=mk('input','',row());this.editSliceCount.disabled=true;
    this.checkAllSlices=mk('input','',row());this.checkAllSlices.type='checkbox';
    const r3=row();this.radParallel=mk('div','',r3);this.editSliceInt=mk('input','',r3);this.editPlaneRot=mk('input','',r3);
    this.radVertical=mk('div','',row());
    const sdc=mk('div','cell_Dialog_IV',row());mk('label','',sdc).textContent='Series Description:';this.editSD=mk('input','form-control_IV Export_SD_Input_IV',sdc);
    const ft=mk('div','footer_Dialog_IV',this.dlgDiv),fc=mk('div','cell_Dialog_IV',ft);this.labelImgCount=mk('label','label_IV',fc);
    const bd=mk('div','Export_Button_Div_IV',fc);for(const k of ['Cancel','Export','Preview']){const x=mk('button','btn_IV',bd);x.textContent=k;this['btn'+k]=x;}
    this.exportParams={expType:8,scope:6,isParallel:true,isVertical:true,rotateAngle:6,sliceCount:1,sliceInterval:1,isAllSlices:true};
    this.tvm=window.__tvms[0];window.__dlg=this;}
    show(){document.body.appendChild(this.modalDiv)}
    setChecked(e,v){e.checked=v} setRadioSelection(e,v){e.dataset.v=v}
    onChangePlaneDir(){this.exportParams.isParallel=this.radParallel.dataset.v==='Parallel'}
    onChangeRotateDir(){this.exportParams.isVertical=this.radVertical.dataset.v==='Vertical'}
    onEditRotationAngle(){this.exportParams.rotateAngle=parseInt(this.editPlaneRot.value,10)}
    updateImageCount(){}
    onBtnExport(){const r=this.tvm.getTileModel().render;window.__exported={start:r.getSlabPosition(),count:this.exportParams.sliceCount,iv:this.exportParams.sliceInterval,pm:r.getProjectionMode(),th:r.getSlabThickness()}}};
});
await p.addScriptTag({content:fs.readFileSync(require('path').join(__dirname,'..','viewer-tweaks.user.js'),'utf8')});await p.waitForTimeout(4500);
// (after the first seconds, when the script puts the three planes on plain MPR)
await p.evaluate(()=>new (window.vendor.app.viewer.ExportDlg)().show());await p.waitForTimeout(500);
const st=()=>p.evaluate(()=>{const d=window.__dlg,r=d.tvm.getTileModel().render;return{on:document.documentElement.classList.contains('vt-exp-on'),svgs:window.__tvms.map(t=>!!t.getTileView().getTileViewportDiv().querySelector('.vt-exp-svg')?1:0).join(''),count:d.editSliceCount.value,iv:d.editSliceInt.value,all:d.exportParams.isAllSlices,slab:r.getSlabPosition(),pm:r.getProjectionMode(),th:r.getSlabThickness(),n:(document.querySelector('.vt-exp-bar .vt-n')||{}).textContent,hidden:document.querySelectorAll('.Dialog_IV .vt-exp-hide').length,backdrop:getComputedStyle(d.modalDiv).pointerEvents,pv:(()=>{const f=window.__tvms[2].getTileModel().render;return{pm:f.getProjectionMode(),th:f.getSlabThickness(),z:Math.round(f.c.z*10)/10}})(),label:(document.querySelector('.vt-exp-pv')||{}).textContent}});
let s=await st();console.log('open',JSON.stringify(s));
if(!s.on||s.svgs!=='0101')errs.push('range should show on the coronal and sagittal views (the fourth shows axial too)');
if(s.count!=='14'||s.iv!=='3'||s.all)errs.push('40 mm at 3 mm should be 14 images');
if(s.pm!==3||s.pv.pm!==1||s.pv.th!==10)errs.push('the fourth view should preview with its own projection (MIP 10 mm), the axial view left alone');
if(!/slice 1 of 14/.test(s.label||''))errs.push('the preview should say which slice it shows');
if(s.hidden<3||s.backdrop!=='none')errs.push('dialog rows or backdrop not handled');
// Docked along the bottom of the lower-left view, two rows, series description filled in.
const dock=await p.evaluate(()=>{const d=window.__dlg,b=d.dlgDiv.getBoundingClientRect(),t=window.__tvms[2].getTileView().getTileViewportDiv().getBoundingClientRect();
  const btn=[...d.dlgDiv.querySelectorAll('.Export_Button_Div_IV button')].map(x=>{const r=x.getBoundingClientRect();return x.textContent+'@'+Math.round(r.left)+'/'+Math.round(r.width)+'x'+Math.round(r.height)});
  return{inside:b.left>=t.left&&b.right<=t.right&&Math.abs(t.bottom-10-b.bottom)<2,sd:d.editSD.value,rowA:!!d.dlgDiv.querySelector('.vt-dock-a #exportOptions_DD_IV')&&!!d.dlgDiv.querySelector('.vt-dock-a .vt-exp-bar'),btn}});
console.log('dock',JSON.stringify(dock));
if(!dock.inside||dock.sd!=='T1 MPRAGE reformat'||!dock.rowA)errs.push('dialog should dock in the lower-left view with the description filled in');
const bx=dock.btn.map(x=>+x.split('@')[1].split('/')[0]),bw=dock.btn.map(x=>x.split('/')[1]);
const xBtn=await p.evaluate(()=>{const x=document.querySelector('.vt-dock-h .vt-x');return !!x&&x.getBoundingClientRect().width>0});
if(bw[0]!=='0x0'||bw[2]!=='0x0'||!/^Save to PACS@/.test(dock.btn[1])||!xBtn)errs.push('only Save to PACS should show, with an X in place of Cancel and no Preview');
// Drag the top end on the coronal view up 20 px (10 mm at 2 px per mm).
const knob=await p.evaluate(()=>{const c=window.__tvms[1].getTileView().getTileViewportDiv().querySelector('circle[data-exp="c1"]').getBoundingClientRect();return [c.left+c.width/2,c.top+c.height/2]});
await p.mouse.move(...knob);await p.mouse.down();await p.mouse.move(knob[0],knob[1]-10,{steps:3});await p.mouse.move(knob[0],knob[1]-20,{steps:3});await p.mouse.up();await p.waitForTimeout(300);
await p.screenshot({path:__dirname+'/exp.png'});s=await st();console.log('dragged',JSON.stringify(s));
if(s.count!=='18'||s.pv.z!==-20||s.slab!==0)errs.push('after the drag: 18 images starting at -20 expected, previewed, the axial view left alone');
const calls=await p.evaluate(()=>window.__calls.filter(c=>/^dir:|^changed:/.test(c)).length);
// Thickness 5.
await p.click('.vt-exp-bar .vt-dist',{clickCount:3});await p.keyboard.type('5');await p.keyboard.press('Enter');await p.waitForTimeout(300);
s=await st();console.log('5 mm',JSON.stringify(s));
if(s.count!=='11'||s.iv!=='5'||s.pv.th!==10)errs.push('51 mm at 5 mm apart should be 11 images, the slab staying 10 mm');
// No radial option: only the thickness and the count.
if(await p.evaluate(()=>!!document.querySelector('.vt-exp-bar [data-m]')))errs.push('the bar should have no radial or parallel buttons');
// Turn the range: the outer part of the top end in the coronal view, dragged down.
const turnAt=await p.evaluate(()=>{const c=window.__tvms[1].getTileView().getTileViewportDiv().querySelector('circle[data-exp="c1"]').getBoundingClientRect();return [c.left+c.width/2+150,c.top+c.height/2]});
await p.mouse.move(...turnAt);await p.mouse.down();await p.mouse.move(turnAt[0],turnAt[1]+20,{steps:3});await p.mouse.move(turnAt[0],turnAt[1]+40,{steps:3});await p.mouse.up();await p.waitForTimeout(300);
const turned=await p.evaluate(()=>{const v=window.__tvms[0].getTileModel().render.v,s=window.__tvms[3].getTileModel().render.v,c=window.__tvms[1].getTileModel().render.v;return{ax:[v.x,v.y,v.z].map(x=>Math.round(x*100)/100),sag:[s.x,s.y,s.z].map(x=>Math.round(x*100)/100),cor:[c.x,c.y,c.z].map(x=>Math.round(x*100)/100),perp:Math.round((v.x*s.x+v.y*s.y+v.z*s.z)*1000)/1000}});
s=await st();console.log('turned',JSON.stringify(turned),JSON.stringify(s));
if(!(Math.abs(turned.ax[2])<0.99)||turned.perp!==0||turned.cor.join()!=='0,1,0'||s.count!=='11'||s.svgs!=='0101')errs.push('turning should tilt axial and sagittal together about the coronal axis, keeping 11 images');
await p.screenshot({path:__dirname+'/exp-turn.png'});
// Scroll the axial view away, then Export: back to the first slice first.
await p.evaluate(()=>window.__dlg.tvm.getTileModel().render.updateSlabPosition(7));
await p.evaluate(()=>window.__dlg.onBtnExport());const ex=await p.evaluate(()=>window.__exported);console.log('export',JSON.stringify(ex));
if(ex.count!==11||ex.iv!==5||ex.pm!==1||ex.th!==10)errs.push('export should have 11 MIP 10 mm images 5 mm apart');
// Close: everything goes, and the view is put back.
await p.evaluate(()=>{window.__dlg.modalDiv.style.display='none'});await p.waitForTimeout(1800);
s=await st();console.log('closed',JSON.stringify(s));
if(s.on||s.svgs!=='0000'||s.pm!==3)errs.push('closing should clear the range and restore the view');
// Opened again and cancelled: the slice shown goes back to where it was.
const before=(await st()).slab;
await p.evaluate(()=>new (window.vendor.app.viewer.ExportDlg)().show());await p.waitForTimeout(400);
await p.locator('.vt-exp-bar .vt-dist').last().click({clickCount:3});await p.keyboard.type('4');await p.keyboard.press('Enter');await p.waitForTimeout(300);
const moved=(await st()).pv;
await p.evaluate(()=>{window.__dlg.modalDiv.style.display='none'});await p.waitForTimeout(600);
s=await st();console.log('cancelled: preview was',JSON.stringify(moved),'now',JSON.stringify(s.pv),'axial',s.slab,s.pm);
if(s.slab!==before||s.pm!==3||s.pv.pm!==1||s.pv.th!==10||Math.abs(s.pv.z-moved.z)<1)errs.push('cancel should leave the axial view as it was and put the fourth view back');
// The fourth view scrolled on its own keeps its place; the axial plane it shows follows.
const sc=async()=>p.evaluate(()=>{const f=window.__tvms[2].getTileModel().render,a=window.__tvms[0].getTileModel().render;return{four:f.getSlabPosition(),ax:a.getSlabPosition(),fv:[f.v.x,f.v.y,f.v.z].map(Math.round).join()}});
const s0=await sc();await p.evaluate(()=>{const f=window.__tvms[2].getTileModel().render;f.updateSlabPosition(f.getSlabPosition()+10)});await p.waitForTimeout(500);const s1=await sc();
console.log('fourth scrolled',JSON.stringify(s0),JSON.stringify(s1));
if(s1.four!==s0.four+10||Math.abs(s1.ax-s0.ax)!==10)errs.push('scrolling the fourth view should stay, and move the plane it shows');
// Switched off with the dialog open: it closes as by Cancel, nothing of the
// script stays, and the next dialog is left alone; on again, the panel is back.
const openDlg=()=>p.evaluate(()=>{const d=new (window.vendor.app.viewer.ExportDlg)();window.__cx=0;d.btnCancel.onclick=()=>{window.__cx++;d.modalDiv.style.display='none'};d.show()});
const off=()=>p.evaluate(()=>{const d=window.__dlg;return{open:d.modalDiv.style.display!=='none',cancels:window.__cx,dock:d.dlgDiv.classList.contains('vt-dock'),cls:[...document.documentElement.classList].filter(c=>/^vt-(exp|dock)/.test(c)).join(),svgs:document.querySelectorAll('.vt-exp-svg').length}});
await openDlg();await p.waitForTimeout(500);let o=await off();if(!o.open||!o.dock)errs.push('panel should be docked before switching off '+JSON.stringify(o));
await p.evaluate(()=>document.activeElement&&document.activeElement.blur());await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(500);o=await off();console.log('off with the panel open',JSON.stringify(o));
if(o.open||o.cancels!==1||o.cls||o.svgs)errs.push('switching off should close the export panel and leave nothing');
await openDlg();await p.waitForTimeout(500);o=await off();console.log('next dialog, off',JSON.stringify(o));if(!o.open||o.dock||o.cls||o.cancels)errs.push('a dialog opened while off should be left alone');
await p.evaluate(()=>window.__dlg.btnCancel.click());await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(500);
await openDlg();await p.waitForTimeout(500);o=await off();if(!o.open||!o.dock)errs.push('panel should be back when on again');
// An export just pressed is not cancelled; refused, the panel closes after it.
await p.evaluate(()=>{window.vendor.app.viewer.ActionExport={isExpPrepInProgress:true};window.__dlg.onBtnExport()});await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(1500);o=await off();if(!o.open||o.cancels)errs.push('an export being prepared should not be cancelled '+JSON.stringify(o));
await p.evaluate(()=>{window.vendor.app.viewer.ActionExport.isExpPrepInProgress=false});await p.waitForTimeout(600);o=await off();console.log('after a refused export',JSON.stringify(o));if(o.open||o.cls||o.cancels!==1)errs.push('a refused export should leave the panel closed once off');
// The same with the viewer not saying it is preparing: held for a second.
await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(400);await openDlg();await p.waitForTimeout(500);await p.evaluate(()=>window.__dlg.onBtnExport());await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(350);o=await off();if(!o.open||o.cancels)errs.push('an export just pressed should be left for a second '+JSON.stringify(o));
await p.waitForTimeout(1200);o=await off();if(o.open||o.cancels!==1)errs.push('then the panel should close '+JSON.stringify(o));
// Off and on again at once: closed, and the next dialog is the panel.
await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(400);await openDlg();await p.waitForTimeout(500);await p.keyboard.press('Alt+Shift+KeyM');await p.keyboard.press('Alt+Shift+KeyM');await p.waitForTimeout(500);o=await off();if(o.open||o.cls)errs.push('off and on at once should close the panel '+JSON.stringify(o));
await openDlg();await p.waitForTimeout(500);o=await off();if(!o.dock)errs.push('the next dialog should be the panel again');
console.log(errs.length?'FAIL\n'+errs.join('\n'):'PASS');await b.close();process.exit(errs.length?1:0);})();
