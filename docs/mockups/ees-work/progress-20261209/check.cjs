// Browser check of design mock 26 (현황, redesigned without dates), revision 1. Walks the mock from its first screen
// to the end at five window sizes and writes the captures and a report. The mock is one local HTML file.
//
//   node docs/mockups/ees-work/progress-20261209/check.cjs [mock.html] [captures dir] [report.json]
//
// Defaults: the built mock beside this folder, this folder for the captures, and
// evals/artifacts/progress-20261209/validation-report.json for the report. Needs Playwright with Chromium.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const ROOT=path.resolve(__dirname,'../../../..');
const FILE=path.resolve(process.argv[2]||path.join(__dirname,'../design-mock-26-progress.html'));
const OUT=path.resolve(process.argv[3]||__dirname);
const REPORT=path.resolve(process.argv[4]||path.join(ROOT,'evals/artifacts/progress-20261209/validation-report.json'));
const SIZES=[[1920,1080],[1440,900],[1366,768],[900,800],[420,800]];
// which screens are kept as pictures, by window width
const SHOTS={1920:['ST1','ST2','ST3'],1366:['ST1'],420:['ST1','ST3']};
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
  const focused=()=>page.evaluate(()=>{const a=document.activeElement,d=a?a.dataset:{};return a?a.tagName+':'+(d.toggle||d.pick||''):'';});
  const inView=sel=>page.evaluate(s=>{const e=document.querySelector(s).getBoundingClientRect(),b=document.querySelector('#ees-work-content').getBoundingClientRect();return e.top>=b.top-1&&e.bottom<=b.bottom+1;},sel);
  // nothing sticks out sideways: the page, the work panel's content, and every part of the new screen
  const fits=async label=>{
   const r=await page.evaluate(()=>{
    const doc=document.documentElement,content=document.querySelector('#ees-work-content'),box=content.getBoundingClientRect(),out=[];
    for(const el of content.querySelectorAll('.ew-pb *')){const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;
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
  const controls=()=>page.evaluate(()=>{const a=[...document.querySelectorAll('#ees-work-panel [aria-controls]')];return {n:a.length,ok:a.every(e=>document.getElementById(e.getAttribute('aria-controls')))};});

  // ---- the strip above the mock
  ok('시안 표시: 1판, 저장·실행 안 됨, 화면 번호',/시안 1 · 저장·실행 안 됨/.test(await text('#mock-badge'))&&await sid()==='ST1');
  ok('CSP: 바깥 자원을 부르지 않음',await page.evaluate(()=>/default-src 'none'/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]').content)));
  ok('안내 줄이 화면 높이의 1/5을 넘지 않음',await page.evaluate(h=>document.querySelector('#mock-guide').getBoundingClientRect().height<=h/5,h));
  ok('화면 바로 보기 단추 3개',await count('#mock-guide [data-step]')===3);
  ok('날짜와 일정에 관한 말이 화면에 없음',await page.evaluate(()=>!/기한|일정|지남|남음|손볼/.test(document.querySelector('#ees-work-panel').innerText)));

  // ---- ST1 · works with a failure, then the table of one kind of work
  if(wide){
   ok('왼쪽 메뉴: 현황이 지금 화면으로 표시, 작업 위치는 접힘',await page.getAttribute('#ees-work-entry [data-home]','aria-current')==='page'&&await page.getAttribute('#ees-work-entry .ew-scope-wrap','data-collapsed')==='true');
   ok('왼쪽 메뉴: 폭 1440 미만이면 그림만 남김',(await page.getAttribute('.fu-side','data-compact'))===String(w<1440));
  }else ok('좁은 창: 왼쪽 메뉴와 대화를 빼고 업무 화면만',!(await page.isVisible('.fu-side'))&&!(await page.isVisible('.fu-chat')));
  ok('ST1: 머리와 첫 목록 사이에 간격(20px 이상)',await page.evaluate(()=>document.querySelector('.ew-pb .ew-center-task-heading').getBoundingClientRect().top-document.querySelector('.ew-pb>.ew-vd-head').getBoundingClientRect().bottom>=20));
  ok('ST1: 제목과 기준 시각',await text('#ees-work-panel h2')==='현황'&&/전체 공장 · 전체 시스템 · 12\. 1\.\(화\) 09:00 기준/.test(await text('.ew-center-scope')));
  ok('ST1: 실패한 업무 2개가 먼저, 그 아래 진행 중인 업무 11개',(await texts('.ew-center-task-heading h3')).join('|')==='실패한 업무 2개|진행 중인 업무 11개');
  ok('ST1: 실패한 업무 줄에 어디의 무슨 분류인지와 실패한 작업 수',(await texts('.ew-pb-card[aria-label="실패한 업무"] .ew-pb-name strong')).join('|')==='FDC 수집 지연 대응|APC 모델 이관'&&(await texts('.ew-pb-card[aria-label="실패한 업무"] .ew-pb-under small')).join('|')==='1공장 · FDC · 장애대응|3공장 · APC · 셋업'&&await count('.ew-pb-card[aria-label="실패한 업무"] .ew-pb-mark')===2);
  ok('ST1: 실패 점은 고리가 있어 모양으로도 구분',await page.evaluate(()=>getComputedStyle(document.querySelector('.ew-pb-mark>.ew-vd-dot')).outlineStyle==='solid'));
  ok('ST1: 표의 분류는 셋업 5 · 운영 5 · 장애대응 1, 처음은 셋업',(await texts('[data-pick]')).join('|')==='셋업5|운영5|장애대응1'&&await page.getAttribute('[data-pick="셋업"]','aria-pressed')==='true');
  let c=await cells();
  ok('ST1: 셋업 표는 업무가 있는 공장만(칸 5개), 없는 공장은 아래 한 줄',c.length===5&&await count('.ew-pb-matrix tbody tr')===2&&await text('.ew-pb-card+.ew-pb-quiet')==='셋업 업무 없음: 1공장, 2공장',c);
  ok('ST1: 칸의 %(작업 수로 셈), 실패가 있는 칸만 색과 글자',c.map(x=>x.f+x.s+x.pct+(x.failed?'!':'')).join(',')==='f3EMS45%,f3APC30%!,f4EMS25%,f4APC11%,f4FDC0%'&&(await texts('.ew-pb-cell .ew-pb-mark')).join('|')==='실패한 업무 1');
  ok('ST1: 표 머리에 어느 분류의 무슨 숫자인지',await text('.ew-pb-matrix thead td')==='셋업 작업 완료율');
  ok('ST1: 칸의 단추가 칸을 다 채움',await page.evaluate(()=>[...document.querySelectorAll('.ew-pb-cell')].every(b=>b.getBoundingClientRect().height>=b.parentElement.getBoundingClientRect().height-1.5)));
  ok('ST1: 가운데 폭이 480px 이상이면 표 그대로',await page.evaluate(()=>{const pb=document.querySelector('.ew-pb'),table=getComputedStyle(document.querySelector('.ew-pb-matrix')).display;return pb.clientWidth>=480?table==='table':table==='block';}));
  if(h>=768&&wide)ok('ST1: 노트북 크기에서도 표가 첫 화면에 걸림',await page.evaluate(()=>document.querySelector('.ew-pb-matrix').getBoundingClientRect().top<document.querySelector('#ees-work-content').getBoundingClientRect().bottom));
  let ctl=await controls();ok('ST1: 접힌 줄은 없는 요소를 가리키지 않음',ctl.n===0,ctl);
  await fits('ST1');await pressable('ST1');await tight('ST1');await shot('ST1');

  // ---- another kind of work in the table
  await page.click('[data-pick="운영"]');
  c=await cells();
  ok('분류를 운영으로: 칸 4개, 실패한 업무는 그대로, 초점은 누른 단추',c.map(x=>x.f+x.s+x.pct).join(',')==='f1EMS45%,f1APC78%,f2EMS80%,f2FDC17%'&&await text('.ew-pb-card+.ew-pb-quiet')==='운영 업무 없음: 3공장, 4공장'&&(await texts('.ew-center-task-heading h3'))[0]==='실패한 업무 2개'&&(await focused())==='BUTTON:운영'&&await inView('[data-pick="운영"]')&&await sid()==='ST1');
  await page.click('[data-pick="장애대응"]');
  c=await cells();
  ok('분류를 장애대응으로: 한 칸, 실패 색',c.length===1&&c[0].f==='f1'&&c[0].s==='FDC'&&c[0].failed&&c[0].pct==='25%');
  await page.click('[data-pick="셋업"]');

  // ---- ST3 from the first screen · a work with a failure opens its stages where it is
  await page.click('[data-toggle=w4]');
  ctl=await controls();
  ok('ST3: 실패한 업무 줄을 누르면 그 아래에 단계 3개, 실패한 작업의 이름',await sid()==='ST3'&&await count('#pb-detail-w4 .ew-pb-stages>li')===3&&/원인 확인\s*작업 1 \/ 2\s*실패: 수집 서버 상태 조회/.test(await text('#pb-detail-w4 .ew-pb-stages>li:nth-child(1) .ew-pb-name'))&&(await focused())==='BUTTON:w4'&&ctl.n===1&&ctl.ok);
  await page.click('[data-open-work]');
  ok('ST3: 업무 화면 열기는 시안 알림(실행 안 됨)',await page.isVisible('#mock-toast')&&/시안/.test(await text('#mock-toast')));
  await page.click('[data-toggle=w8]');
  ok('ST3: 다른 줄을 누르면 앞의 것은 접히고 누른 줄이 화면 안에 남음',await count('#pb-detail-w4')===0&&await count('#pb-detail-w8')===1&&await inView('[data-toggle=w8]'));
  await page.click('[data-toggle=w8]');
  ok('다시 누르면 접힘',await sid()==='ST1'&&await count('.ew-pb-detail')===0);

  // ---- ST2 · a cell, a factory's name, a system's name: every work there, whatever its kind
  await page.evaluate(()=>{document.querySelector('#ees-work-content').scrollTop=1e5;});
  const home=await page.evaluate(()=>document.querySelector('#ees-work-content').scrollTop);
  await page.click('.ew-pb-cell[data-scope-f=f3][data-scope-s=EMS]');
  ok('ST2: 칸을 누르면 그 범위의 목록, 제목으로 초점, 분류 단추 없음',await sid()==='ST2'&&await text('#ees-work-panel h2')==='3공장 · EMS'&&await count('.ew-pb-row')===1&&(await focused())==='H2:'&&await count('[data-pick]')===0);
  ok('ST2: 범위가 다 정해지면 줄 아래는 분류만',await text('.ew-pb-row .ew-pb-under small')==='셋업');
  await page.click('[data-scope-clear]');
  const back=await page.evaluate(()=>document.querySelector('#ees-work-content').scrollTop);
  ok('경로의 현황을 누르면 전체로, 보던 자리로',await sid()==='ST1'&&Math.abs(back-home)<=48,{home,back});
  await page.click('.ew-pb-matrix tbody th button[data-scope-f=f3]');
  ok('ST2: 공장 이름은 그 공장의 업무 전부, 실패가 있는 것부터, 줄 아래에 시스템과 분류',await text('#ees-work-panel h2')==='3공장 · 전체 시스템'&&await text('.ew-center-task-heading h3')==='진행 중인 업무 2개'&&(await texts('.ew-pb-row .ew-pb-name strong')).join('|')==='APC 모델 이관|신규 라인 EES 셋업'&&(await texts('.ew-pb-row .ew-pb-under small')).join('|')==='APC · 셋업|EMS · 셋업');
  await fits('ST2');await tight('ST2');await shot('ST2');
  await page.click('[data-scope-clear]');
  await page.click('.ew-pb-matrix thead th button[data-scope-s=APC]');
  ok('ST2: 시스템 이름은 모든 분류의 업무 3개(제목의 수와 줄 수가 같음)',await text('#ees-work-panel h2')==='전체 공장 · APC'&&await text('.ew-center-task-heading h3')==='진행 중인 업무 3개'&&(await texts('.ew-pb-row .ew-pb-under small')).join('|')==='3공장 · 셋업|1공장 · 운영|4공장 · 셋업');
  await page.click('[data-scope-clear]');
  await page.click('[data-pick="운영"]');
  await page.click('.ew-pb-matrix tbody th button[data-scope-f=f1]');
  ok('ST2: 운영 표에서 들어가도 다른 분류의 실패한 업무가 맨 위에 보임',(await texts('.ew-pb-row .ew-pb-name strong')).join('|')==='FDC 수집 지연 대응|일일 시스템 점검|주간 설비 점검|배포 CR 판정'&&/실패한 작업 1/.test(await text('.ew-pb-row:nth-child(2) .ew-pb-under')));

  // ---- the keyboard
  await step('ST1');
  await page.focus('.ew-pb-cell[data-scope-f=f4][data-scope-s=APC]');await page.keyboard.press('Enter');
  ok('키보드: 칸에서 Enter로 들어감, 제목의 초점 표시는 2px',await text('#ees-work-panel h2')==='4공장 · APC'&&await page.evaluate(()=>document.activeElement.tagName==='H2'&&parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=2));
  await page.focus('[data-toggle=w10]');await page.keyboard.press('Enter');
  ok('키보드: 줄에서 Enter로 펼침, 초점 표시가 보임',await count('#pb-detail-w10')===1&&await page.evaluate(()=>{const s=getComputedStyle(document.activeElement);return s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2;}));

  // ---- ST3 · the screen as the strip shows it
  await step('ST3');
  ok('ST3: 3공장의 APC 모델 이관이 펼쳐짐, 적용 제외는 세지 않고 적음',await sid()==='ST3'&&await count('#pb-detail-w8 .ew-pb-stages>li')===3&&/이관\s*작업 2 \/ 10\s*실패: 모델 파일 검증/.test(await text('#pb-detail-w8 .ew-pb-stages>li:nth-child(2)'))&&(await texts('#pb-detail-w8 .ew-pb-progress strong')).join('|')==='100%|20%|0%');
  await fits('ST3');await pressable('ST3');await shot('ST3');
  await page.click('[data-toggle=w7]');
  ok('ST3: 적용 제외는 단계 줄에 따로 적음(분모에서 뺌)',/인터페이스 검증\s*작업 0 \/ 8 · 적용 제외 2/.test(await text('#pb-detail-w7 .ew-pb-stages>li:nth-child(4)')));
  if(wide){await page.click('#ees-work-entry [data-home]');ok('왼쪽 메뉴의 현황을 누르면 처음으로',await sid()==='ST1'&&await page.getAttribute('[data-pick="셋업"]','aria-pressed')==='true');}
  await step('ST1');
  await page.click('[data-refresh]');
  ok('새로 고침은 시안 알림',/시안/.test(await text('#mock-toast')));
  if(w>=1440){await page.click('#ees-work-entry .ew-nav-links button[aria-label="실행 기록"]');ok('왼쪽 메뉴의 다른 항목은 이번 시안에서 다루지 않는다고 알림',/다루지 않습니다/.test(await text('#mock-toast')));}
  for(const id of ['ST1','ST2','ST3']){await step(id);ok(`화면 바로 보기 ${id}`,await sid()===id);}
  ok('같은 id가 두 번 쓰이지 않음',await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length;}));
  await page.close();
 }
 await browser.close();
 const failed=checks.filter(c=>!c.pass);
 const clean=!problems.pageErrors.length&&!problems.consoleErrors.length&&!problems.requests.length;
 fs.mkdirSync(path.dirname(REPORT),{recursive:true});
 fs.writeFileSync(REPORT,JSON.stringify({file:path.basename(FILE),revision:1,sizes:SIZES.map(s=>s.join('x')),checks:checks.length,passed:checks.length-failed.length,failed,problems,names:checks.map(c=>c.name)},null,1)+'\n');
 console.log(`${checks.length-failed.length}/${checks.length}`,clean?'no page errors':JSON.stringify(problems));
 for(const f of failed)console.log('FAIL',f.name,JSON.stringify(f.detail));
 process.exit(failed.length||!clean?1:0);
})();
