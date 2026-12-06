// Browser check of design mock 24 (현황), revision 4. Walks the mock from its first screen to the end at six window
// sizes and writes the captures and a report. Nothing of the product is started; the mock is one local HTML file.
//
//   node docs/mockups/ees-work/progress-board-20261130/check.cjs [mock.html] [captures dir] [report.json]
//
// Defaults: the built mock beside this folder, this folder for the captures, and
// evals/artifacts/progress-board-20261130/validation-report.json for the report. Needs Playwright with Chromium.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const ROOT=path.resolve(__dirname,'../../../..');
const FILE=path.resolve(process.argv[2]||path.join(__dirname,'../design-mock-24-progress-board.html'));
const OUT=path.resolve(process.argv[3]||__dirname);
const REPORT=path.resolve(process.argv[4]||path.join(ROOT,'evals/artifacts/progress-board-20261130/validation-report.json'));
const SIZES=[[1920,1080],[1440,900],[1366,768],[900,800],[640,800],[420,800]];
// which screens are kept as pictures, by window width
const SHOTS={1920:['MN1','MN10','MN11','MN12','MN2','MN3','MN5','MN7','MN8','MN9'],1440:['MN1'],1366:['MN1','MN11','MN3'],420:['MN1','MN3','MN5']};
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
  const wide=w>=1000,narrow=!wide;
  const sid=async()=>((await page.textContent('#mock-badge')).match(/MN\d+/)||[''])[0];
  const text=async s=>((await page.textContent(s))||'').replace(/\s+/g,' ').trim();
  const texts=s=>page.$$eval(s,els=>els.map(e=>e.textContent.replace(/\s+/g,' ').trim()));
  const count=s=>page.locator(s).count();
  const step=async id=>{await page.click(`#mock-guide [data-step="${id}"]`);};
  const shot=async id=>{if(!(SHOTS[w]||[]).includes(id))return;await page.evaluate(()=>{document.querySelector('#mock-toast').hidden=true;});await page.screenshot({path:path.join(OUT,w===1920?`${id}.png`:wide?`${id}-${w}.png`:`narrow-${id}-${w}.png`)});};
  const focused=()=>page.evaluate(()=>{const a=document.activeElement,d=a?a.dataset:{};return a?a.tagName+':'+(d.toggle||d.tab||d.pick||d.fold||''):'';});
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
  const cells=()=>page.$$eval('.ew-pb-cell',els=>els.map(e=>({f:e.dataset.scopeF,s:e.dataset.scopeS,pct:e.querySelector('strong').textContent,flag:e.dataset.flag||'',n:+e.getAttribute('aria-label').match(/업무 (\d+)개/)[1]})));

  // ---- the strip above the mock
  ok('시안 표시: 4판, 저장·실행 안 됨, 화면 번호',/시안 4 · 저장·실행 안 됨/.test(await text('#mock-badge'))&&await sid()==='MN1');
  ok('CSP: 바깥 자원을 부르지 않음',await page.evaluate(()=>/default-src 'none'/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]').content)));
  const guideHeight=await page.evaluate(()=>document.querySelector('#mock-guide').getBoundingClientRect().height);
  ok('안내 줄이 화면 높이의 1/5을 넘지 않음',guideHeight<=h/5,guideHeight);
  ok(narrow?'좁은 창에서는 안내 글이 접힌 채 시작':'넓은 창에서는 안내 글이 펴진 채 시작',(await page.isVisible('#mock-step-text'))===wide);
  await page.click('#mock-fold');ok('안내 접기/펴기가 바뀜',(await page.isVisible('#mock-step-text'))===narrow);
  await page.click('#mock-fold');
  ok('화면 바로 보기 단추 10개',await count('#mock-guide [data-step]')===10);

  // ---- MN1 · the first screen: what needs a look, then the table of one kind of work
  if(wide){
   ok('왼쪽 메뉴: 현황이 지금 화면으로 표시, 작업 위치는 접힘',await page.getAttribute('#ees-work-entry [data-home]','aria-current')==='page'&&await page.getAttribute('#ees-work-entry .ew-scope-wrap','data-collapsed')==='true');
   ok('왼쪽 메뉴: 폭 1440 미만이면 그림만 남김',(await page.getAttribute('.fu-side','data-compact'))===String(w<1440));
  }else ok('좁은 창: 왼쪽 메뉴와 대화를 빼고 업무 화면만',!(await page.isVisible('.fu-side'))&&!(await page.isVisible('.fu-chat')));
  ok('MN1: 제목과 기준 시각',await text('#ees-work-panel h2')==='현황'&&/12\. 1\.\(화\) 09:00 기준/.test(await text('.ew-center-scope')));
  const heads=await texts('.ew-center-task-heading h3');
  ok('MN1: 손볼 업무 4개가 먼저, 그 아래 진행 중인 업무 12개',heads[0]==='손볼 업무 4개'&&heads[1]==='진행 중인 업무 12개',heads);
  ok('MN1: 손볼 업무는 분류와 상관없이, 오래 지난 것부터, 실패는 그 뒤',(await texts('.ew-pb-card[aria-label="손볼 업무"] .ew-pb-name strong')).join('|')==='신규 공장 횡전개|FDC 수집 지연 대응|신규 라인 EES 셋업|APC 모델 이관'&&(await texts('.ew-pb-card[aria-label="손볼 업무"] .ew-pb-name small'))[1]==='1공장 · FDC · 장애대응');
  ok('MN1: 줄에 어디의 무슨 분류인지, 며칠 지났는지가 단계 이름보다 먼저',await text('.ew-pb-row:nth-child(2) .ew-pb-name small')==='4공장 · EMS · 셋업'&&/11\. 25\.\(수\)\s*6일 지남 · AP·DB 인프라 준비/.test(await text('.ew-pb-row:nth-child(2) .ew-pb-due')));
  ok('MN1: 며칠 지났는지가 잘리지 않음',await page.evaluate(()=>[...document.querySelectorAll('.ew-pb-due[data-late=true]>small')].every(e=>{const r=document.createRange();r.selectNodeContents(e);const full=r.getBoundingClientRect().width;return e.clientWidth>=Math.min(full,60);})));
  ok('MN1: 표의 분류는 셋업 5 · 운영 6 · 장애대응 1, 처음은 셋업',(await texts('[data-pick]')).join('|')==='셋업5|운영6|장애대응1'&&await page.getAttribute('[data-pick="셋업"]','aria-pressed')==='true');
  let c=await cells();
  ok('MN1: 셋업 표는 업무가 있는 공장만(칸 5개, 업무 5개), 없는 공장은 분류와 함께 아래 한 줄',c.length===5&&c.reduce((a,x)=>a+x.n,0)===5&&await count('.ew-pb-matrix tbody tr')===2&&/셋업 업무 없음: 공장 공통, 1공장, 2공장/.test(await text('.ew-pb-card+.ew-pb-quiet')),c);
  ok('MN1: 3공장 EMS 45%, 문제 있는 칸 3개만 색과 글자(무엇을 센 것인지 함께)',c.find(x=>x.f==='f3'&&x.s==='EMS').pct==='45%'&&c.filter(x=>x.flag).map(x=>x.f+x.s+x.flag).join(',')==='f3EMSlate,f3APCfailed,f4EMSlate'&&(await texts('.ew-pb-cell .ew-pb-mark')).join('|')==='기한 지난 업무 1|실패한 업무 1|기한 지난 업무 1');
  ok('MN1: 표 머리에 어느 분류의 무슨 숫자인지',/셋업 작업 완료율/.test(await text('.ew-pb-matrix thead td')));
  ok('MN1: 칸의 단추가 칸을 다 채움',await page.evaluate(()=>[...document.querySelectorAll('.ew-pb-cell')].every(b=>b.getBoundingClientRect().height>=b.parentElement.getBoundingClientRect().height-1.5)));
  ok('MN1: 가운데 폭이 480px 이상이면 표 그대로',await page.evaluate(()=>{const pb=document.querySelector('.ew-pb'),table=getComputedStyle(document.querySelector('.ew-pb-matrix')).display;return pb.clientWidth>=480?table==='table':table==='block';}));
  ok('일정표와 걸러 보기 단추는 없음(1판에서 뺌)',await count('[data-view]')===0&&await count('[data-filter]')===0);
  ok('MN1: 표시가 붙은 줄도 다른 줄과 같은 높이(넓은 화면)',await page.evaluate(()=>{if(document.querySelector('.ew-pb').clientWidth<700)return true;const h=[...document.querySelectorAll('.ew-pb-card[aria-label="손볼 업무"] button.ew-pb-line')].map(e=>e.getBoundingClientRect().height);return Math.max(...h)-Math.min(...h)<=1;}));
  ok('MN1: 손볼 업무가 다섯 이하면 접는 단추가 없음',await count('[data-fold=watch]')===0);
  ok('MN1: 실패 표시의 점은 고리가 있어 기한 지남의 점과 모양이 다름',await page.evaluate(()=>{const ring=k=>getComputedStyle(document.querySelector(`.ew-pb-mark[data-kind=${k}]>.ew-vd-dot`)).outlineStyle;return ring('failed')==='solid'&&ring('late')==='none';}));
  if(h>=768&&wide)ok('MN1: 노트북 크기에서도 표가 첫 화면에 걸림',await page.evaluate(()=>document.querySelector('.ew-pb-matrix').getBoundingClientRect().top<document.querySelector('#ees-work-content').getBoundingClientRect().bottom));
  await fits('MN1');await pressable('MN1');await tight('MN1');await shot('MN1');

  // ---- MN3 · a line opens what is under it, where it is
  const inView=sel=>page.evaluate(s=>{const e=document.querySelector(s).getBoundingClientRect(),b=document.querySelector('#ees-work-content').getBoundingClientRect();return e.top>=b.top-1&&e.bottom<=b.bottom+1;},sel);
  const controls=()=>page.evaluate(()=>{const a=[...document.querySelectorAll('#ees-work-panel [aria-controls]')];return {n:a.length,ok:a.every(e=>document.getElementById(e.getAttribute('aria-controls')))};});
  let ctl=await controls();ok('MN1: 접힌 줄은 없는 요소를 가리키지 않음',ctl.n===0&&ctl.ok,ctl);
  await page.click('[data-toggle=w9]');
  ctl=await controls();ok('MN3: 펼친 줄만 펼쳐진 내용을 가리키고 그 요소가 있음',ctl.n===1&&ctl.ok&&await page.getAttribute('[data-toggle=w9]','aria-controls')==='pb-detail-w9',ctl);
  ok('MN3: 줄을 누르면 그 아래에 단계 5개와 마지막 기한(다른 해는 해를 적음)',await sid()==='MN3'&&await count('#pb-detail-w9 .ew-pb-stages>li')===5&&/마지막 기한 2027\. 1\. 15\.\(금\)/.test(await text('#pb-detail-w9 .ew-pb-foot small'))&&(await focused())==='BUTTON:w9');
  ok('MN3: 단계 줄에 작업 수, 기한, 며칠 지났는지',/AP·DB 인프라 준비\s*작업 2 \/ 12/.test(await text('#pb-detail-w9 .ew-pb-stages>li:nth-child(2) .ew-pb-name'))&&/11\. 25\.\(수\)\s*6일 지남/.test(await text('#pb-detail-w9 .ew-pb-stages>li:nth-child(2) .ew-pb-due'))&&await text('#pb-detail-w9 .ew-pb-stages>li:nth-child(1) .ew-pb-due')==='완료');
  await page.click('[data-open-work]');
  ok('MN3: 업무 화면 열기는 시안 알림(실행 안 됨)',await page.isVisible('#mock-toast')&&/시안/.test(await text('#mock-toast')));
  await page.click('[data-toggle=w8]');
  ok('MN3: 위의 줄이 펼쳐진 채 아래 줄을 눌러도 누른 줄이 화면 안에 남음',await count('#pb-detail-w9')===0&&await count('#pb-detail-w8')===1&&await inView('[data-toggle=w8]')&&(await focused())==='BUTTON:w8');
  await page.click('[data-toggle=w4]');
  ok('MN3: 실패한 작업은 그 단계 줄에 이름으로',/실패: 수집 서버 상태 조회/.test(await text('#pb-detail-w4 .ew-pb-stages>li:nth-child(1)')));
  await page.click('[data-toggle=w4]');
  ok('MN3: 다시 누르면 접힘',await sid()==='MN1'&&await count('.ew-pb-detail')===0);

  // ---- MN10 · another kind of work in the table
  await page.click('[data-pick="운영"]');
  c=await cells();
  ok('MN10: 운영으로 바꾸면 그 업무만의 표(칸 5개, 업무 6개), 손볼 업무는 그대로',await sid()==='MN10'&&c.length===5&&c.reduce((a,x)=>a+x.n,0)===6&&c.find(x=>x.f==='all'&&x.s==='EMS').pct==='29%'&&/운영 업무 없음: 3공장, 4공장/.test(await text('.ew-pb-card+.ew-pb-quiet'))&&/운영 작업 완료율/.test(await text('.ew-pb-matrix thead td'))&&(await texts('.ew-center-task-heading h3'))[0]==='손볼 업무 4개'&&(await focused())==='BUTTON:운영'&&await inView('[data-pick="운영"]'));
  await fits('MN10');await shot('MN10');
  await page.click('[data-pick="장애대응"]');
  c=await cells();
  ok('MN10: 장애대응은 한 칸, 실패가 있으면 실패 색',c.length===1&&c[0].f==='f1'&&c[0].s==='FDC'&&c[0].flag==='failed');
  await page.click('[data-pick="셋업"]');

  // ---- MN2 · a cell, a factory's name, a system's name: every work there, whatever its kind
  await page.evaluate(()=>{document.querySelector('#ees-work-content').scrollTop=1e5;});
  const home=await page.evaluate(()=>document.querySelector('#ees-work-content').scrollTop);
  await page.click('.ew-pb-cell[data-scope-f=f3][data-scope-s=EMS]');
  ok('MN2: 칸을 누르면 그 범위의 목록, 제목으로 초점, 분류 단추는 없음',await sid()==='MN2'&&await text('#ees-work-panel h2')==='3공장 · EMS'&&await count('.ew-pb-row')===1&&(await focused())==='H2:'&&await count('.ew-pb section')===0&&await count('[data-pick]')===0);
  ok('MN2: 범위가 다 정해지면 줄 아래는 분류',await text('.ew-pb-row .ew-pb-name small')==='셋업');
  await page.click('[data-scope-clear]');
  const back=await page.evaluate(()=>document.querySelector('#ees-work-content').scrollTop);
  ok('경로의 현황을 누르면 전체로, 보던 자리로',await sid()==='MN1'&&await count('.ew-pb-matrix')===1&&Math.abs(back-home)<=48,{home,back});
  await page.click('.ew-pb-matrix tbody th button[data-scope-f=f4]');
  ok('MN2: 공장 이름은 그 공장의 업무 3개, 문제 있는 것부터, 줄 아래에 시스템과 분류',await text('#ees-work-panel h2')==='4공장 · 전체 시스템'&&/진행 중인 업무 3개/.test(await text('.ew-center-task-heading h3'))&&(await texts('.ew-pb-row .ew-pb-name small')).join(',')==='EMS · 셋업,APC · 셋업,FDC · 셋업'&&/6일 지남/.test(await text('.ew-pb-row:nth-child(2) .ew-pb-due')));
  await fits('MN2');await tight('MN2');await shot('MN2');
  await page.click('[data-scope-clear]');
  await page.click('.ew-pb-matrix thead th button[data-scope-s=APC]');
  ok('MN2: 시스템 이름은 모든 분류의 업무 3개(제목의 수와 줄 수가 같음), 실패한 것부터',await text('#ees-work-panel h2')==='전체 공장 · APC'&&/진행 중인 업무 3개/.test(await text('.ew-center-task-heading h3'))&&(await texts('.ew-pb-row .ew-pb-name small')).join(',')==='3공장 · 셋업,1공장 · 운영,4공장 · 셋업'&&/실패한 작업 1/.test(await text('.ew-pb-row:nth-child(2) .ew-pb-name')));
  await page.click('[data-scope-clear]');
  await page.click('.ew-pb-matrix thead th button[data-scope-s=FDC]');
  ok('MN2: 셋업 표에서 들어가도 다른 분류의 기한 지난 업무가 맨 위에 보임',(await texts('.ew-pb-row .ew-pb-name strong')).join('|')==='FDC 수집 지연 대응|주간 설비 점검|신규 공장 횡전개'&&/5일 지남/.test(await text('.ew-pb-row:nth-child(2) .ew-pb-due')));
  await page.click('[data-tab=schedule]');
  ok('MN5: 그 범위의 일정에도 기한 지남 묶음이 있음',await count('.ew-pb-group[data-kind=late] .ew-pb-row')===1);
  await step('MN1');

  // ---- the keyboard
  await page.focus('.ew-pb-cell[data-scope-f=f3][data-scope-s=APC]');await page.keyboard.press('Enter');
  ok('키보드: 칸에서 Enter로 들어감, 제목의 초점 표시는 제품의 것',await text('#ees-work-panel h2')==='3공장 · APC'&&await page.evaluate(()=>{const s=getComputedStyle(document.activeElement);return document.activeElement.tagName==='H2'&&parseFloat(s.outlineWidth)>=2;}));
  await page.focus('[data-toggle=w8]');await page.keyboard.press('Enter');
  ok('키보드: 줄에서 Enter로 펼침, 초점 표시가 보임',await count('#pb-detail-w8')===1&&await page.evaluate(()=>{const s=getComputedStyle(document.activeElement);return s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2;}));
  await fits('MN3');await pressable('MN3');
  await step('MN3');await shot('MN3');
  await step('MN1');

  // ---- MN5 · the schedule: unfinished stages of every kind by their due day
  await page.click('[data-tab=schedule]');
  const groups=()=>page.$$eval('.ew-pb-group',els=>els.map(e=>`${e.dataset.kind}:${e.querySelector('h4 small').textContent}:${e.querySelectorAll('.ew-pb-row').length}`).join(' '));
  ok('MN5: 모든 분류의 단계 30개: 지남 3 · 이번 주 12 · 다음 주 3, 그 뒤 10과 기한 없음 2는 접힘',await sid()==='MN5'&&await groups()==='late:3:3 week:12:12 next:3:3 far:10:0 none:2:0'&&/완료 안 된 단계 30개/.test(await text('.ew-center-task-heading h3'))&&await count('[data-pick]')===0,await groups());
  ok('MN5: 줄은 업무 이름, 그 아래 단계와 어디 것인지, 가장 오래 지난 것이 맨 위',await text('.ew-pb-row:first-child .ew-pb-name strong')==='신규 공장 횡전개'&&await text('.ew-pb-row:first-child .ew-pb-name small')==='AP·DB 인프라 준비 · 4공장 · EMS'&&/6일 지남/.test(await text('.ew-pb-row:first-child .ew-pb-due')));
  ok('MN5: 실패는 막대의 색만이 아니라 글자로도',/실패한 작업 1/.test(await text('[data-toggle="w8-1"]'))&&/실패한 작업 1/.test(await text('[data-toggle="w4-0"]')));
  await fits('MN5');await pressable('MN5');await tight('MN5');await shot('MN5');
  await page.click('[data-fold=far]');
  ok('MN5: 그 뒤만 펴짐(10줄), 초점이 그 단추에 남음',await count('.ew-pb-group[data-kind=far] .ew-pb-row')===10&&await count('.ew-pb-group[data-kind=none] .ew-pb-row')===0&&(await focused())==='BUTTON:far');
  await page.focus('[data-fold=none]');await page.keyboard.press('Enter');
  ok('MN5: 기한 없음을 펴면 2줄',await count('.ew-pb-group[data-kind=none] .ew-pb-row')===2&&(await focused())==='BUTTON:none');
  // a line far down opens where it is: the same tab, the line still on the window, what opened under it in view
  await page.click('[data-toggle="w11-2"]');
  ok('MN5: 아래쪽 줄을 누르면 제자리에서 펼쳐지고 누른 줄과 펼친 내용이 화면 안에 있음',await sid()==='MN5'&&await count('#pb-detail-w11-2 .ew-pb-stages>li')===3&&await inView('[data-toggle="w11-2"]')&&await page.evaluate(()=>{const d=document.querySelector('#pb-detail-w11-2').getBoundingClientRect(),b=document.querySelector('#ees-work-content').getBoundingClientRect();return d.top<b.bottom&&(d.bottom<=b.bottom+1||d.height>b.height-80);})&&(await focused())==='BUTTON:w11-2');
  await page.click('[data-toggle="w9-2"]');
  ok('MN5: 다른 줄을 눌러도 누른 줄이 화면 안에 남음',await count('#pb-detail-w11-2')===0&&await count('#pb-detail-w9-2')===1&&await inView('[data-toggle="w9-2"]'));
  await fits('MN5 펼친 뒤');
  await page.click('[data-tab=progress]');await page.click('[data-pick="운영"]');await page.click('.ew-pb-cell[data-scope-f=f2][data-scope-s=FDC]');await page.click('[data-tab=schedule]');
  ok('MN5: 범위 안의 일정은 그 범위만, 접힌 묶음뿐이면 펴서 보임',/완료 안 된 단계 2개/.test(await text('.ew-center-task-heading h3'))&&await count('.ew-pb-row')===2&&await count('[data-fold]')===0);
  if(wide){await page.click('#ees-work-entry [data-home]');ok('왼쪽 메뉴의 현황을 누르면 처음으로',await sid()==='MN1'&&await page.getAttribute('[data-pick="셋업"]','aria-pressed')==='true');}

  // ---- MN11 · many works that need a look: five are shown, the rest are one press away
  await step('MN11');
  ok('MN11: 손볼 업무 8개 가운데 가장 오래 지난 다섯만 보이고 나머지는 한 줄',await sid()==='MN11'&&(await texts('.ew-center-task-heading h3')).join('|')==='손볼 업무 8개|진행 중인 업무 16개'&&(await texts('.ew-pb-card[aria-label="손볼 업무"] .ew-pb-name strong')).join('|')==='EES 버전 올리기|신규 공장 횡전개|FDC 수집 지연 대응|신규 라인 EES 셋업|월간 정기 점검'&&await text('[data-fold=watch]')==='나머지 3개'&&(await texts('[data-pick]')).join('|')==='셋업7|운영8|장애대응1');
  await fits('MN11');await pressable('MN11');await shot('MN11');
  await page.click('[data-fold=watch]');
  ok('MN11: 나머지를 펴면 8줄, 초점과 자리가 그 단추에 남음',await count('.ew-pb-card[aria-label="손볼 업무"] .ew-pb-row')===8&&await text('[data-fold=watch]')==='접기'&&(await focused())==='BUTTON:watch'&&await page.evaluate(()=>{const e=document.querySelector('[data-fold=watch]').getBoundingClientRect(),b=document.querySelector('#ees-work-content').getBoundingClientRect();return e.top>=b.top-1&&e.bottom<=b.bottom+1;}));
  await tight('MN11 편 뒤');
  await page.click('[data-fold=watch]');
  ok('MN11: 다시 누르면 다섯 줄',await count('.ew-pb-card[aria-label="손볼 업무"] .ew-pb-row')===5);

  // ---- MN12 · nothing needs a look: said in a line, not left out
  await step('MN12');
  c=await cells();
  ok('MN12: 손볼 업무가 없으면 묶음이 사라지지 않고 한 줄로 알림',await sid()==='MN12'&&await text('.ew-pb-clear')==='손볼 업무 없음'&&await count('.ew-pb-card[aria-label="손볼 업무"]')===0&&(await texts('.ew-center-task-heading h3')).join('|')==='진행 중인 업무 8개'&&(await texts('[data-pick]')).join('|')==='셋업2|운영6|장애대응0'&&c.length===2&&c.every(x=>!x.flag)&&await count('.ew-pb-problem')===0);
  await fits('MN12');await pressable('MN12');await shot('MN12');

  // ---- the other states, from the strip
  await step('MN7');
  ok('MN7: 진행 중인 업무가 없으면 한 줄과 단추 하나',await sid()==='MN7'&&/진행 중인 업무가 없습니다/.test(await text('.ew-pb-empty'))&&await count('.ew-pb-empty button')===1&&await count('.ew-center-tabs')===0);
  await fits('MN7');await shot('MN7');
  await step('MN8');
  c=await cells();
  ok('MN8: 맡은 시스템만(EMS 한 열, 셋업 2 · 운영 4 · 장애대응 0)',await sid()==='MN8'&&await count('.ew-pb-matrix thead th')===1&&c.length===2&&(await texts('[data-pick]')).join('|')==='셋업2|운영4|장애대응0'&&/전체 공장 · EMS/.test(await text('.ew-center-scope'))&&(await texts('.ew-center-task-heading h3'))[0]==='손볼 업무 2개');
  await page.click('[data-pick="운영"]');ok('MN8: 분류를 바꿔도 화면 번호는 MN8',await sid()==='MN8');
  if(wide)ok('MN8: 계정 이름이 바뀜',await page.evaluate(()=>document.querySelector('#fu-account').textContent)==='EMS 공용 계정');
  await fits('MN8');await shot('MN8');
  await step('MN9');
  ok('MN9: 못 불러오면 무엇이 안 됐는지와 다시 불러오기만, 기준 시각은 적지 않음',await sid()==='MN9'&&/현황을 불러오지 못했습니다/.test(await text('.ew-pb-problem'))&&await count('.ew-center-tabs')===0&&await count('.ew-pb-card')===0&&!/기준/.test(await text('.ew-center-scope')));
  await page.click('[data-refresh]');ok('MN9: 위쪽 새로 고침으로도 다시 불러옴',await sid()==='MN1');
  await step('MN9');
  await fits('MN9');await pressable('MN9');await shot('MN9');
  await page.click('[data-reload]');
  ok('MN9: 다시 불러오면 처음 화면',await sid()==='MN1'&&(await texts('.ew-center-task-heading h3'))[1]==='진행 중인 업무 12개');
  await page.click('[data-refresh]');
  ok('새로 고침은 시안 알림',/시안/.test(await text('#mock-toast')));
  if(w>=1440){await page.click('#ees-work-entry .ew-nav-links button[aria-label="실행 기록"]');ok('왼쪽 메뉴의 다른 항목은 이번 시안에서 다루지 않는다고 알림',/다루지 않습니다/.test(await text('#mock-toast')));}
  for(const id of ['MN1','MN10','MN11','MN12','MN2','MN3','MN5','MN7','MN8','MN9']){await step(id);ok(`화면 바로 보기 ${id}`,await sid()===id);}
  ok('같은 id가 두 번 쓰이지 않음',await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length;}));
  await page.close();
 }
 await browser.close();
 const failed=checks.filter(c=>!c.pass);
 const clean=!problems.pageErrors.length&&!problems.consoleErrors.length&&!problems.requests.length;
 fs.mkdirSync(path.dirname(REPORT),{recursive:true});
 fs.writeFileSync(REPORT,JSON.stringify({file:path.basename(FILE),revision:4,sizes:SIZES.map(s=>s.join('x')),checks:checks.length,passed:checks.length-failed.length,failed,problems,names:checks.map(c=>c.name)},null,1)+'\n');
 console.log(`${checks.length-failed.length}/${checks.length}`,clean?'no page errors':JSON.stringify(problems));
 for(const f of failed)console.log('FAIL',f.name,JSON.stringify(f.detail));
 process.exit(failed.length||!clean?1:0);
})();
