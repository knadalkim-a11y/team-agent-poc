// Browser check of design mock 27 (대시보드, without dates), revision 3. Walks the mock from its first screen
// to the end at five window sizes and writes the captures and a report. The mock is one local HTML file.
//
//   node docs/mockups/ees-work/progress-20261209/check.cjs [mock.html] [captures dir] [report.json]
//
// Defaults: the built mock beside this folder, this folder for the captures, and
// evals/artifacts/progress-20261209/validation-report.json for the report. Needs Playwright with Chromium.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const ROOT=path.resolve(__dirname,'../../../..');
const FILE=path.resolve(process.argv[2]||path.join(__dirname,'../design-mock-27-progress.html'));
const OUT=path.resolve(process.argv[3]||__dirname);
const REPORT=path.resolve(process.argv[4]||path.join(ROOT,'evals/artifacts/progress-20261209/validation-report.json'));
const SIZES=[[1920,1080],[1440,900],[1366,768],[900,800],[420,800]];
// which screens are kept as pictures, by window width
const SHOTS={1920:['ST1','ST2','ST3'],1366:['ST1'],420:['ST1']};
const checks=[];const problems={pageErrors:[],consoleErrors:[],requests:[]};
let where='';
const ok=(name,cond,detail)=>{checks.push(Object.assign({name:`${where} · ${name}`,pass:!!cond},cond?{}:{detail:detail===undefined?null:detail}));};

(async()=>{
 const browser=await chromium.launch();
 fs.mkdirSync(OUT,{recursive:true});
 for(const [w,h] of SIZES){
  where=`${w}x${h}`;
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1});
  page.on('pageerror',e=>problems.pageErrors.push(`${where}: ${e}`));
  page.on('console',m=>{if(m.type()==='error')problems.consoleErrors.push(`${where}: ${m.text()}`);});
  page.on('request',r=>{const u=r.url();if(!u.startsWith('file://')&&!u.startsWith('data:'))problems.requests.push(`${where}: ${u}`);});
  await page.goto('file://'+FILE);
  const wide=w>=1000;
  const sid=async()=>((await page.textContent('#mock-badge')).match(/ST\d/)||[''])[0];
  const text=async s=>((await page.textContent(s))||'').replace(/\s+/g,' ').trim();
  const texts=s=>page.$$eval(s,els=>els.map(e=>e.textContent.replace(/\s+/g,' ').trim()));
  const count=s=>page.locator(s).count();
  const step=async id=>{await page.click(`#mock-guide [data-step="${id}"]`);};
  const shot=async id=>{if(!(SHOTS[w]||[]).includes(id))return;await page.evaluate(()=>{document.querySelector('#mock-toast').hidden=true;});await page.screenshot({path:path.join(OUT,w===1920?`${id}.png`:wide?`${id}-${w}.png`:`narrow-${id}-${w}.png`)});};
  const focused=()=>page.evaluate(()=>{const a=document.activeElement,d=a?a.dataset:{};return a?a.tagName+':'+(d.tab||''):'';});
  // nothing sticks out sideways: the page, the work panel's content, and every part of the new screen
  const fits=async label=>{
   const r=await page.evaluate(()=>{
    const doc=document.documentElement,content=document.querySelector('#ees-work-content'),box=content.getBoundingClientRect(),out=[];
    for(const el of content.querySelectorAll('.ew-db *')){const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;
     if(r.right>box.right+1||r.left<box.left-1)out.push(`${el.className||el.tagName}:${Math.round(r.left)}-${Math.round(r.right)}`);}
    return {page:doc.scrollWidth<=window.innerWidth,content:content.scrollWidth<=content.clientWidth+1,out:out.slice(0,5)};
   });
   ok(`${label}: 화면이 옆으로 넘치지 않음`,r.page&&r.content&&!r.out.length,r);
  };
  // every button of the panel can be named and is tall enough to press (the way back above the title is the product's own, 20px)
  const pressable=async label=>{
   const bad=await page.evaluate(()=>[...document.querySelectorAll('#ees-work-panel button:not(.ew-run-back)')].filter(b=>{const r=b.getBoundingClientRect();if(!r.width)return false;const name=(b.getAttribute('aria-label')||b.textContent||'').trim();return !name||r.height<28;}).map(b=>`${b.className}:${Math.round(b.getBoundingClientRect().height)}`).slice(0,5));
   ok(`${label}: 단추마다 이름이 있고 높이 28px 이상`,!bad.length,bad);
  };
  // lines of one card touch each other: no band between them
  const tight=async label=>ok(`${label}: 줄 사이에 빈 띠가 없음`,await page.evaluate(()=>[...document.querySelectorAll('.ew-pb-card')].every(card=>{const r=[...card.querySelectorAll(':scope>.ew-pb-row')].map(e=>e.getBoundingClientRect());return r.every((b,i)=>!i||Math.abs(b.top-r[i-1].bottom)<=1.5);})));
  const cells=()=>page.$$eval('.ew-pb-cell',els=>els.map(e=>({f:e.dataset.scopeF,s:e.dataset.scopeS,pct:e.querySelector('strong').textContent,failed:e.hasAttribute('data-failed'),n:+e.getAttribute('aria-label').match(/업무 (\d+)개/)[1]})));

  // ---- the strip above the mock
  ok('시안 표시: 3판, 저장·실행 안 됨, 화면 번호',/시안 3 · 저장·실행 안 됨/.test(await text('#mock-badge'))&&await sid()==='ST1');
  ok('CSP: 바깥 자원을 부르지 않음',await page.evaluate(()=>/default-src 'none'/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]').content)));
  ok('안내 줄이 화면 높이의 1/5을 넘지 않음',await page.evaluate(h=>document.querySelector('#mock-guide').getBoundingClientRect().height<=h/5,h));
  ok('화면 바로 보기 단추 3개',await count('#mock-guide [data-step]')===3);
  ok('날짜와 일정에 관한 말이 화면에 없음',await page.evaluate(()=>!/기한|일정|지남|남음|손볼/.test(document.querySelector('#ees-work-panel').innerText)));

  // ---- the left menu · 대시보드 is a mode of its own
  if(wide){
   const modes=await page.$$eval('#ees-work-entry .ew-mode>button',bs=>bs.map(b=>{const r=b.getBoundingClientRect();return {name:b.getAttribute('aria-label'),on:b.getAttribute('aria-pressed'),top:Math.round(r.top),left:r.left,right:r.right,w:r.width,fits:b.scrollWidth<=b.clientWidth+1};}));
   const box=await page.evaluate(()=>{const r=document.querySelector('#ees-work-entry .ew-mode').getBoundingClientRect();return {left:r.left,right:r.right};});
   ok('왼쪽 메뉴: 모드 단추 셋(업무, 워크스페이스, 대시보드), 대시보드가 눌림',modes.map(m=>m.name+':'+m.on).join('|')==='업무:false|워크스페이스:false|대시보드:true',modes);
   ok('왼쪽 메뉴: 대시보드에서는 작업 위치·실행 기록·업무 목록이 없음',await count('#ees-work-entry .ew-scope-wrap')===0&&await count('#ees-work-entry .ew-nav-links')===0&&await count('#ees-work-entry .ew-workflows')===0);
   ok('왼쪽 메뉴: 폭 1440 미만이면 그림만 남김',(await page.getAttribute('.fu-side','data-compact'))===String(w<1440));
   if(w>=1440){
    ok('왼쪽 메뉴: 모드 단추 셋이 한 줄에, 글자가 잘리지 않음, 틀 밖으로 나가지 않음',new Set(modes.map(m=>m.top)).size===1&&modes.every(m=>m.fits&&m.left>=box.left-0.5&&m.right<=box.right+0.5),modes);
    ok('왼쪽 메뉴: 펼친 메뉴의 모드 단추에는 그림이 없음',await page.evaluate(()=>[...document.querySelectorAll('#ees-work-entry .ew-mode>button>:is(.ew-icon,svg)')].every(e=>getComputedStyle(e).display==='none')));
    ok('왼쪽 메뉴: 눌린 모드만 흰 바탕',(await page.$$eval('#ees-work-entry .ew-mode>button',bs=>bs.map(b=>getComputedStyle(b).backgroundColor))).join('|')==='rgba(0, 0, 0, 0)|rgba(0, 0, 0, 0)|rgb(255, 255, 255)');
   }else{
    ok('접힌 메뉴: 모드 단추 셋이 세로로, 폭 17px, 그림이 보임',new Set(modes.map(m=>m.top)).size===3&&modes.every(m=>Math.round(m.w)===17)&&await page.evaluate(()=>[...document.querySelectorAll('#ees-work-entry .ew-mode>button>:is(.ew-icon,svg)')].every(e=>getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().width>0)),modes);
   }
   ok('위쪽 막대의 이름이 대시보드',await text('.fu-top strong')==='대시보드');
  }else ok('좁은 창: 왼쪽 메뉴와 대화를 빼고 업무 화면만',!(await page.isVisible('.fu-side'))&&!(await page.isVisible('.fu-chat')));

  // ---- ST1 · the 셋업 tab: every factory by every system
  ok('ST1: 제목, 범위, 기준 시각',await text('#ees-work-panel h2')==='대시보드'&&await text('.ew-center-scope')==='전체 공장 · 전체 시스템 · 12. 1.(화) 09:00 기준');
  ok('ST1: 탭 셋(셋업, 운영, 장애대응), 셋업이 눌림',(await texts('.ew-db>.ew-tabs>button')).join('|')==='셋업|운영|장애대응'&&(await page.$$eval('.ew-db>.ew-tabs>button',bs=>bs.map(b=>b.getAttribute('aria-pressed')))).join('|')==='true|false|false');
  ok('ST1: 탭은 제품의 공통 탭(업무 화면과 같은 부품, 같은 자리)',await page.evaluate(()=>{const n=document.querySelector('#ees-work-content>.ew-tabs');return !!n&&n.classList.contains('ew-center-tabs')&&n.previousElementSibling.classList.contains('ew-vd-head');}));
  ok('ST1: 탭과 첫 제목 사이에 간격(16px 이상)',await page.evaluate(()=>document.querySelector('.ew-pb .ew-center-task-heading').getBoundingClientRect().top-document.querySelector('.ew-db>.ew-tabs').getBoundingClientRect().bottom>=16));
  ok('ST1: 맨 위 목록 없이 셋업 표 하나',(await texts('.ew-center-task-heading h3')).join('|')==='진행 중인 셋업 업무 5개'&&await count('.ew-pb-row')===0);
  let c=await cells();
  ok('ST1: 셋업 표는 업무가 있는 공장만(칸 5개), 없는 공장은 아래 한 줄',c.length===5&&await count('.ew-pb-matrix tbody tr')===2&&await text('.ew-pb-card+.ew-pb-quiet')==='셋업 업무 없음: 1공장, 2공장',c);
  ok('ST1: 칸의 %(작업 수로 셈), 실패 칸만 색',c.map(x=>x.f+x.s+x.pct+(x.failed?'!':'')).join(',')==='f3EMS48%,f3APC30%!,f4EMS25%,f4APC11%,f4FDC0%');
  ok('ST1: 봐야 할 업무가 있는 칸은 그 이유를 말로',(await texts('.ew-pb-cell .ew-pb-mark')).join('|')==='판정 필요 1 · 1일째|실패 · 5일째|9일째 움직임 없음|8일째 움직임 없음');
  ok('ST1: 실패 점만 고리가 있어 모양으로도 구분',await page.evaluate(()=>{const ring=k=>getComputedStyle(document.querySelector(`.ew-pb-mark[data-kind=${k}]>.ew-vd-dot`)).outlineStyle;return ring('failed')==='solid'&&ring('judge')==='none'&&ring('idle')==='none';}));
  ok('ST1: 표 머리는 무슨 숫자인지',await text('.ew-pb-matrix thead td')==='작업 완료율');
  ok('ST1: 칸의 단추가 칸을 다 채움',await page.evaluate(()=>[...document.querySelectorAll('.ew-pb-cell')].every(b=>b.getBoundingClientRect().height>=b.parentElement.getBoundingClientRect().height-1.5)));
  ok('ST1: 가운데 폭이 480px 이상이면 표 그대로',await page.evaluate(()=>{const pb=document.querySelector('.ew-pb'),table=getComputedStyle(document.querySelector('.ew-pb-matrix')).display;return pb.clientWidth>=480?table==='table':table==='block';}));
  if(h>=768&&wide)ok('ST1: 노트북 크기에서도 표가 첫 화면에 걸림',await page.evaluate(()=>document.querySelector('.ew-pb-matrix').getBoundingClientRect().top<document.querySelector('#ees-work-content').getBoundingClientRect().bottom));
  ok('ST1: 펼치는 줄이 없음(단계별 진행은 업무 화면의 것)',await count('[aria-expanded]:not(#mock-fold)')===0&&await count('.ew-pb-detail')===0);
  await fits('ST1');await pressable('ST1');await shot('ST1');

  // ---- ST3 · 운영 and 장애대응: left to their own design
  await page.click('.ew-db>.ew-tabs>[data-tab=ops]');
  ok('ST3: 운영 탭을 누르면 눌림, 초점은 탭에',await sid()==='ST3'&&await page.getAttribute('[data-tab=ops]','aria-pressed')==='true'&&(await focused())==='BUTTON:ops');
  ok('ST3: 운영 탭은 시안 표시로 비워 둠(제품 부품 없음)',/시안 · 운영 탭에서 무엇을 보일지는 따로 설계합니다/.test(await text('.ew-pb .mk-note'))&&await count('.ew-pb .ew-pb-card')===0&&await page.evaluate(()=>getComputedStyle(document.querySelector('.mk-note')).borderStyle==='dashed'));
  await page.click('.ew-db>.ew-tabs>[data-tab=incident]');
  ok('ST3: 장애대응 탭도 같음',/시안 · 장애대응 탭/.test(await text('.ew-pb .mk-note'))&&await page.getAttribute('[data-tab=incident]','aria-pressed')==='true');
  await fits('ST3');await pressable('ST3');await shot('ST3');
  await page.focus('[data-tab=setup]');await page.keyboard.press('Enter');
  ok('키보드: 탭에서 Enter로 셋업으로, 초점 표시가 보임',await sid()==='ST1'&&await page.evaluate(()=>{const s=getComputedStyle(document.activeElement);return document.activeElement.dataset.tab==='setup'&&s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=1;}));

  // ---- ST2 · a cell, a factory's name, a system's name: the setup works there
  await page.evaluate(()=>{document.querySelector('#ees-work-content').scrollTop=1e5;});
  const home=await page.evaluate(()=>document.querySelector('#ees-work-content').scrollTop);
  await page.click('.ew-pb-cell[data-scope-f=f3][data-scope-s=EMS]');
  ok('ST2: 칸을 누르면 그 범위의 목록, 제목으로 초점, 탭은 없음',await sid()==='ST2'&&await text('#ees-work-panel h2')==='3공장 · EMS'&&await count('.ew-pb-row')===1&&(await focused())==='H2:'&&await count('.ew-db>.ew-tabs')===0);
  ok('ST2: 범위가 다 정해지면 줄 아래는 지금 단계만',await text('.ew-pb-row .ew-pb-under small')==='시스템 설치 단계 3/5');
  ok('ST2: 경로는 대시보드 · 셋업으로 돌아감',await text('.ew-center-breadcrumb .ew-run-back')==='대시보드 · 셋업');
  await page.click('.ew-pb-row .ew-pb-line');
  ok('ST2: 업무 줄을 누르면 업무 화면으로 간다는 시안 알림',await page.isVisible('#mock-toast')&&/업무의 화면/.test(await text('#mock-toast')));
  await page.click('[data-scope-clear]');
  const back=await page.evaluate(()=>document.querySelector('#ees-work-content').scrollTop);
  ok('경로를 누르면 셋업 탭으로, 보던 자리로',await sid()==='ST1'&&await page.getAttribute('[data-tab=setup]','aria-pressed')==='true'&&Math.abs(back-home)<=48,{home,back});
  await page.click('.ew-pb-matrix tbody th button[data-scope-f=f3]');
  ok('ST2: 공장 이름은 그 공장의 셋업 업무 전부, 봐야 할 것부터, 줄 아래에 시스템과 지금 단계',await text('#ees-work-panel h2')==='3공장 · 전체 시스템'&&await text('.ew-center-task-heading h3')==='셋업 업무 2개'&&(await texts('.ew-pb-row .ew-pb-name strong')).join('|')==='APC 모델 이관|신규 라인 EES 셋업'&&(await texts('.ew-pb-row .ew-pb-under small')).join('|')==='APC · 이관 단계 2/3|EMS · 시스템 설치 단계 3/5'&&(await texts('.ew-pb-row .ew-pb-mark')).join('|')==='실패 · 5일째|판정 필요 1 · 1일째');
  ok('ST2: 줄 사이 머리와 간격(머리 아래 20px 이상)',await page.evaluate(()=>document.querySelector('.ew-pb .ew-center-task-heading').getBoundingClientRect().top-document.querySelector('.ew-db>.ew-vd-head').getBoundingClientRect().bottom>=20));
  await fits('ST2');await pressable('ST2');await tight('ST2');await shot('ST2');
  await page.click('[data-scope-clear]');
  await page.click('.ew-pb-matrix thead th button[data-scope-s=APC]');
  ok('ST2: 시스템 이름은 그 시스템의 셋업 업무 2개, 실패가 먼저',await text('#ees-work-panel h2')==='전체 공장 · APC'&&await text('.ew-center-task-heading h3')==='셋업 업무 2개'&&(await texts('.ew-pb-row .ew-pb-under small')).join('|')==='3공장 · 이관 단계 2/3|4공장 · 사전준비 단계 1/4'&&(await texts('.ew-pb-row .ew-pb-mark')).join('|')==='실패 · 5일째');
  await page.click('[data-scope-clear]');

  // ---- the keyboard
  await page.focus('.ew-pb-cell[data-scope-f=f4][data-scope-s=APC]');await page.keyboard.press('Enter');
  ok('키보드: 칸에서 Enter로 들어감, 제목의 초점 표시는 2px',await text('#ees-work-panel h2')==='4공장 · APC'&&await page.evaluate(()=>document.activeElement.tagName==='H2'&&parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=2));
  await page.focus('.ew-pb-row .ew-pb-line');await page.keyboard.press('Enter');
  ok('키보드: 업무 줄에서 Enter로 업무 화면 알림, 초점 표시가 보임',/업무의 화면/.test(await text('#mock-toast'))&&await page.evaluate(()=>{const s=getComputedStyle(document.activeElement);return s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2;}));

  // ---- the rest
  if(wide){
   await page.click('#ees-work-entry [data-home]');ok('왼쪽 메뉴의 대시보드를 누르면 셋업 탭 처음으로',await sid()==='ST1'&&await text('#ees-work-panel h2')==='대시보드');
   await page.click('#ees-work-entry .ew-mode [data-mode=work]');ok('왼쪽 메뉴의 업무·워크스페이스는 이번 시안에서 다루지 않는다고 알림',/다루지 않습니다/.test(await text('#mock-toast')));
  }
  await step('ST1');
  await page.click('[data-refresh]');
  ok('새로 고침은 시안 알림',/시안/.test(await text('#mock-toast')));
  for(const id of ['ST1','ST2','ST3']){await step(id);ok(`화면 바로 보기 ${id}`,await sid()===id);}
  ok('같은 id가 두 번 쓰이지 않음',await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length;}));
  await page.close();
 }
 await browser.close();
 const failed=checks.filter(c=>!c.pass);
 const clean=!problems.pageErrors.length&&!problems.consoleErrors.length&&!problems.requests.length;
 fs.mkdirSync(path.dirname(REPORT),{recursive:true});
 fs.writeFileSync(REPORT,JSON.stringify({file:path.basename(FILE),revision:3,sizes:SIZES.map(s=>s.join('x')),checks:checks.length,passed:checks.length-failed.length,failed,problems,names:checks.map(c=>c.name)},null,1)+'\n');
 console.log(`${checks.length-failed.length}/${checks.length}`,clean?'no page errors':JSON.stringify(problems));
 for(const f of failed)console.log('FAIL',f.name,JSON.stringify(f.detail));
 process.exit(failed.length||!clean?1:0);
})();
