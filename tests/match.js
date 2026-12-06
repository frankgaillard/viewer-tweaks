// Compare similar series: each prior's best series (plane, kind of sequence,
// contrast, words in common) is the one the viewer takes, even when its name
// differs (none from a later study or another region); names are back as they were afterwards. Made-up series only.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
const src=fs.readFileSync(path.join(__dirname,'..','viewer-tweaks.user.js'),'utf8');
await p.setContent('<html><body></body></html>');
await p.evaluate(()=>{
  const SAG={rdcX:0,rdcY:1,rdcZ:0,cdcX:0,cdcY:0,cdcZ:-1},AX={rdcX:1,rdcY:0,rdcZ:0,cdcX:0,cdcY:1,cdcZ:0},COR={rdcX:1,rdcY:0,rdcZ:0,cdcX:0,cdcY:0,cdcZ:-1};
  const ser=(n,pl,uuid)=>Object.assign({uuid:uuid||n,dispName:n,modality:'MR',images:[{}],imgSpacing:[1,1,1]},pl);
  const st=(id,series)=>({studyId:{studyInstanceId:id,dataSource:'P'},series});
  const cur=Object.assign(st('CUR',[ser('T1 sag MPRAGE',SAG,'pick'),ser('T2 ax',AX)]),{dateTime:'2026-01-01T10:00:00',procedure:{d:'MRI Brain'}});
  window.__studies={A:st('A',[ser('Ax T1 MPRAGE',AX),ser('T2 sag',SAG),ser('T1 sagittal MPRAGE2',SAG),ser('T1 sag MPRAGE +C',SAG)]),
    B:st('B',[ser('T1 MPRAGE',COR),ser('sag 3D T1 mprage',SAG)]),C:st('C',[ser('DWI',AX),ser('FLAIR ax',AX)]),D:st('D',[ser('t1 sag mprage',SAG),ser('T1 sag MPRAGE2',SAG)]),
    E:Object.assign(st('E',[ser('T1 sag MPRAGE',SAG)]),{dateTime:'2026-05-01T10:00:00',procedure:{d:'MRI Brain'}}),
    I:st('I',[ser('T1 sag MPRAGE_MPR_Tra',{}),ser('T1 MPRAGE MPR',{}),ser('T1 MPRAGE MPR sag',{})]),
    H:st('H',[ser('COR FLAIR MPR',SAG),ser('T1 SAG MPRAGE',SAG)]),
    G:Object.assign(st('G',[ser('T1 sag MPRAGE',SAG)]),{dateTime:'2024-05-01T10:00:00',procedure:{d:'MRI Shoulder Left'}})};
  window.__names=()=>Object.values(window.__studies).map(s=>s.series.map(x=>x.dispName).join('|')).join(' / ');
  window.__before=window.__names();
  const isM=(a,b)=>a&&b&&a.studyInstanceId===b.studyInstanceId;
  class LC{compareSimilarSeries(m){const want=m.description.replace(/\s/g,'').toLowerCase();window.__res={};let n=0;
    const done=(study)=>{n++;if(isM(study.studyId,cur.studyId))return;const k=study.series.findIndex(s=>s.dispName.replace(/\s/g,'').toLowerCase()===want);window.__res[study.studyId.studyInstanceId]=k};
    for(const id of m.studyIds){if(isM(id,cur.studyId)){done(cur);continue}window.vendor.app.viewer.StudyService.instance.loadStudy({id},done)}}}
  const svc={loadStudy(params,cb){const s=window.__studies[params.id.studyInstanceId];if(/[CD]/.test(params.id.studyInstanceId))setTimeout(()=>cb(s),20);else cb(s)}};
  window.vendor={app:{viewer:{MainViewModel:class{},LayoutController:LC,StudyService:{instance:svc},
    StudyIdentifier:{isMatching:isM},StudyContext:{currentStudy:cur,currentStudyId:cur.studyId,getStudy:()=>null}}}};});
await p.addScriptTag({content:src});await p.waitForTimeout(1600);
const fails=[];
await p.evaluate(()=>{const V=window.vendor.app.viewer;new V.LayoutController().compareSimilarSeries({description:'T1 sag MPRAGE',studyId:V.StudyContext.currentStudyId,seriesId:'pick',studyIds:['CUR','A','B','C','D','E','G','H','I'].map(x=>({studyInstanceId:x,dataSource:'P'}))})});
await p.waitForTimeout(200);
const r=await p.evaluate(()=>({res:window.__res,same:window.__names()===window.__before,own:Object.prototype.hasOwnProperty.call(window.vendor.app.viewer.StudyService.instance,'loadStudy'),fn:typeof window.vendor.app.viewer.StudyService.instance.loadStudy}));
console.log(JSON.stringify(r));
const want={A:2,B:1,C:-1,D:0,E:-1,G:-1,H:1,I:2};
for(const k in want)if(r.res[k]!==want[k])fails.push(k+' got '+r.res[k]+' want '+want[k]);
if(!r.same)fails.push('names changed');if(!r.own||r.fn!=='function')fails.push('loadStudy not restored');
console.log(fails.length||errs.length?'FAIL':'PASS',fails,errs);await b.close();if(fails.length||errs.length)process.exit(1)})();
