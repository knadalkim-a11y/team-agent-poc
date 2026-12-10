// Browser check of design mock 28 (대시보드 · 장애대응 탭), revision 1. Walks the mock from its first screen to the end
// at five window sizes and writes the captures and a report. The mock is one local HTML file.
//
//   node docs/mockups/ees-work/incident-20261210/check.cjs [mock.html] [captures dir] [report.json]
//
// Defaults: the built mock beside this folder, this folder for the captures, and
// evals/artifacts/incident-20261210/validation-report.json for the report. Needs Playwright with Chromium.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const ROOT=path.resolve(__dirname,'../../../..');
const FILE=path.resolve(process.argv[2]||path.join(__dirname,'../design-mock-28-incident.html'));
const OUT=path.resolve(process.argv[3]||__dirname);
const REPORT=path.resolve(process.argv[4]||path.join(ROOT,'evals/artifacts/incident-20261210/validation-report.json'));
const SIZES=[[1920,1080],[1440,900],[1366,768],[900,800],[420,800]];
// which screens are kept as pictures, by window width
const SHOTS={1920:['IN1','IN2'],1440:['IN1'],1366:['IN1'],420:['IN1']};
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
  const sid=async()=>((await page.textContent('#mock-badge')).match(/IN\d|빈 탭/)||[''])[0];
  // an element's words, its parts (a small text and a mark, two spans) joined by one space
  await page.evaluate(()=>{window.__words=e=>e?[...e.childNodes].map(n=>n.nodeType===1&&n.childElementCount?window.__words(n):(n.textContent||'').replace(/\s+/g,' ').trim()).filter(Boolean).join(' '):'';});
  const text=s=>page.$eval(s,e=>window.__words(e));
  const texts=s=>page.$$eval(s,els=>els.map(e=>window.__words(e)));
  const count=s=>page.locator(s).count();
  const step=async id=>{await page.click(`#mock-guide [data-step="${id}"]`);};
  const shot=async id=>{if(!(SHOTS[w]||[]).includes(id))return;await page.evaluate(()=>{document.querySelector('#mock-toast').hidden=true;});await page.screenshot({path:path.join(OUT,w===1920?`${id}.png`:wide?`${id}-${w}.png`:`narrow-${id}-${w}.png`)});};
  const focused=()=>page.evaluate(()=>{const a=document.activeElement,d=a?a.dataset:{};return a?a.tagName+':'+(d.tab||d.days||''):'';});
  // one list's lines as "name count | under" (the under line holds how many are open now and a mark)
  const list=i=>page.$$eval(`.ew-in-lists>div:nth-child(${i}) .ew-pb-row`,rows=>rows.map(r=>{const t=s=>window.__words(r.querySelector(s));return `${t('.ew-pb-name>strong')} ${t('.ew-pb-progress>strong')}${t('.ew-pb-under')?' '+t('.ew-pb-under'):''}`;}).join(', '));
  const quiet=i=>page.$$eval(`.ew-in-lists>div:nth-child(${i})>.ew-pb-quiet`,els=>els.map(e=>window.__words(e)).join(''));
  const incidents=s=>page.$$eval(`${s} .ew-pb-row`,rows=>rows.map(r=>{const t=q=>window.__words(r.querySelector(q));return `${t('.ew-pb-name>strong')} / ${t('.ew-pb-under')} / ${t('.ew-in-when')}`;}));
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
  // a name is never cut short (the names of systems and factories are short; a crushed column shows them as "E…")
  const names=async label=>ok(`${label}: 이름이 잘리지 않음`,await page.evaluate(()=>[...document.querySelectorAll('.ew-in-count .ew-pb-name>strong,.ew-in-count.ew-pb-head>span')].every(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().height<=24)));

  // ---- the strip above the mock
  ok('시안 표시: 1판, 저장·실행 안 됨, 화면 번호',/시안 1 · 저장·실행 안 됨/.test(await text('#mock-badge'))&&await sid()==='IN1');
  ok('CSP: 바깥 자원을 부르지 않음',await page.evaluate(()=>/default-src 'none'/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]').content)));
  ok('안내 줄이 화면 높이의 1/5을 넘지 않음',await page.evaluate(h=>document.querySelector('#mock-guide').getBoundingClientRect().height<=h/5,h));
  ok('화면 바로 보기 단추 2개',await count('#mock-guide [data-step]')===2);
  ok('기한·일정·담당에 관한 말이 화면에 없음',await page.evaluate(()=>!/기한|일정|지남|남음|손볼|담당/.test(document.querySelector('#ees-work-panel').innerText)));

  // ---- the left menu · the frame of mock 27 revision 3
  if(wide){
   const modes=await page.$$eval('#ees-work-entry .ew-mode>button',bs=>bs.map(b=>{const r=b.getBoundingClientRect();return {name:b.getAttribute('aria-label'),on:b.getAttribute('aria-pressed'),top:Math.round(r.top),left:r.left,right:r.right,w:r.width,fits:b.scrollWidth<=b.clientWidth+1};}));
   const box=await page.evaluate(()=>{const r=document.querySelector('#ees-work-entry .ew-mode').getBoundingClientRect();return {left:r.left,right:r.right};});
   ok('왼쪽 메뉴: 모드 단추 셋(업무, 워크스페이스, 대시보드), 대시보드가 눌림',modes.map(m=>m.name+':'+m.on).join('|')==='업무:false|워크스페이스:false|대시보드:true',modes);
   ok('왼쪽 메뉴: 대시보드에서는 작업 위치·실행 기록·업무 목록이 없음',await count('#ees-work-entry .ew-scope-wrap')===0&&await count('#ees-work-entry .ew-nav-links')===0&&await count('#ees-work-entry .ew-workflows')===0);
   ok('왼쪽 메뉴: 폭 1440 미만이면 그림만 남김',(await page.getAttribute('.fu-side','data-compact'))===String(w<1440));
   if(w>=1440)ok('왼쪽 메뉴: 모드 단추 셋이 한 줄에, 글자가 잘리지 않음, 틀 밖으로 나가지 않음',new Set(modes.map(m=>m.top)).size===1&&modes.every(m=>m.fits&&m.left>=box.left-0.5&&m.right<=box.right+0.5),modes);
   else ok('접힌 메뉴: 모드 단추 셋이 세로로, 그림이 보임',new Set(modes.map(m=>m.top)).size===3&&await page.evaluate(()=>[...document.querySelectorAll('#ees-work-entry .ew-mode>button>:is(.ew-icon,svg)')].every(e=>getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().width>0)),modes);
   ok('위쪽 막대의 이름이 대시보드',await text('.fu-top strong')==='대시보드');
  }else ok('좁은 창: 왼쪽 메뉴와 대화를 빼고 업무 화면만',!(await page.isVisible('.fu-side'))&&!(await page.isVisible('.fu-chat')));

  // ---- IN1 · the 장애대응 tab: how many started in 30 days, by system and by factory
  ok('IN1: 제목, 범위(모든 공장·시스템), 기준 시각',await text('#ees-work-panel h2')==='대시보드'&&await text('.ew-center-scope')==='전체 공장 · 전체 시스템 · 12. 1.(화) 09:00 기준');
  ok('IN1: 탭 셋(셋업, 운영, 장애대응), 장애대응이 눌림',(await texts('.ew-db>.ew-tabs>button')).join('|')==='셋업|운영|장애대응'&&(await page.$$eval('.ew-db>.ew-tabs>button',bs=>bs.map(b=>b.getAttribute('aria-pressed')))).join('|')==='false|false|true');
  ok('IN1: 기간 단추 셋(7일, 30일, 90일), 처음은 30일',(await texts('.ew-in-period>button')).join('|')==='7일|30일|90일'&&(await page.$$eval('.ew-in-period>button',bs=>bs.map(b=>b.getAttribute('aria-pressed')))).join('|')==='false|true|false'&&await page.getAttribute('.ew-in-period','role')==='group');
  ok('IN1: 기간은 탭 바로 아래, 첫 제목 위',await page.evaluate(()=>{const tabs=document.querySelector('.ew-db>.ew-tabs').getBoundingClientRect(),tools=document.querySelector('.ew-in-tools').getBoundingClientRect(),h3=document.querySelector('.ew-pb h3').getBoundingClientRect();return tools.top-tabs.bottom>=16&&tools.bottom<h3.top;}));
  ok('IN1: 기간 단추는 제품의 나눔 단추 값(바탕 회색, 눌린 것만 흰 바탕)',await page.evaluate(()=>{const g=getComputedStyle(document.querySelector('.ew-in-period')).backgroundColor,b=[...document.querySelectorAll('.ew-in-period>button')].map(e=>getComputedStyle(e).backgroundColor);return g!=='rgba(0, 0, 0, 0)'&&b.join('|')==='rgba(0, 0, 0, 0)|rgb(255, 255, 255)|rgba(0, 0, 0, 0)';}));
  ok('IN1: 전체 한 줄(30일 동안 14건, 진행 중 3, 실패 1)',await text('.ew-pb .ew-center-task-heading h3')==='30일 동안 시작된 장애 14건'&&await text('.ew-pb .ew-center-task-heading>.ew-pb-under')==='진행 중 3 실패 1');
  ok('IN1: 시스템별 목록, 많은 순서(진행 중과 실패·판정 필요)',await list(1)==='EMS 6 진행 중 1 실패 1, FDC 5 진행 중 1 판정 필요 1, APC 3 진행 중 1',await list(1));
  ok('IN1: 공장별 목록, 많은 순서',await list(2)==='3공장 7 진행 중 1 실패 1, 2공장 4 진행 중 1, 1공장 3 진행 중 1 판정 필요 1',await list(2));
  ok('IN1: 장애가 없는 시스템·공장은 목록 아래 한 줄',await quiet(1)==='30일 동안 장애 없음: EGIS, EPT'&&await quiet(2)==='30일 동안 장애 없음: 4공장');
  ok('IN1: 목록 머리는 무슨 숫자인지',(await texts('.ew-in-lists .ew-pb-head')).join('|')==='시스템별 30일 동안 시작된 장애|공장별 30일 동안 시작된 장애');
  ok('IN1: 막대는 두 목록이 같은 잣대(가장 많은 7건이 끝까지)',(await page.$$eval('.ew-in-bar>i',is=>is.map(i=>parseFloat(i.style.width).toFixed(1)))).join(',')==='85.7,71.4,42.9,100.0,57.1,42.9');
  ok('IN1: 막대는 한 가지 색(탭 밑줄과 같은 강조색), 뒤에 바탕 막대가 없음',await page.evaluate(()=>{const accent=getComputedStyle(document.querySelector('.ew-db>.ew-tabs>[aria-pressed=true]'),'::after').backgroundColor;return [...document.querySelectorAll('.ew-in-bar>i')].every(i=>getComputedStyle(i).backgroundColor===accent)&&[...document.querySelectorAll('.ew-in-bar')].every(b=>getComputedStyle(b).backgroundColor==='rgba(0, 0, 0, 0)');}));
  ok('IN1: 실패 점만 고리가 있어 모양으로도 구분',await page.evaluate(()=>{const ring=k=>getComputedStyle(document.querySelector(`.ew-pb-mark[data-kind=${k}]>.ew-vd-dot`)).outlineStyle;return ring('failed')==='solid'&&ring('judge')==='none';}));
  ok('IN1: 자리가 넉넉하면(720px 이상) 두 목록이 나란히, 아니면 위아래',await page.evaluate(()=>{const pb=document.querySelector('.ew-pb'),[a,b]=[...document.querySelectorAll('.ew-in-lists>div')].map(e=>e.getBoundingClientRect());return pb.clientWidth>=720?Math.abs(a.top-b.top)<1&&b.left>a.right:b.top>a.bottom;}));
  ok('IN1: 줄마다 읽는 이름이 있음(무슨 숫자인지 말로)',(await page.getAttribute('.ew-in-lists>div:nth-child(1) .ew-pb-row button','aria-label'))==='EMS, 30일 동안 시작된 장애 6건, 진행 중 1, 실패 1');
  if(h>=768&&wide)ok('IN1: 노트북 크기에서도 첫 목록이 첫 화면에 걸림',await page.evaluate(()=>document.querySelector('.ew-in-lists .ew-pb-row').getBoundingClientRect().bottom<document.querySelector('#ees-work-content').getBoundingClientRect().bottom));
  await names('IN1');await fits('IN1');await pressable('IN1');await tight('IN1');await shot('IN1');

  // ---- the time
  await page.click('.ew-in-period [data-days="7"]');
  ok('기간 7일: 눌림, 초점은 그 단추에',await page.getAttribute('[data-days="7"]','aria-pressed')==='true'&&(await focused())==='BUTTON:7');
  ok('기간 7일: 5건, 진행 중은 그대로 3(언제 시작했든)',await text('.ew-pb .ew-center-task-heading h3')==='7일 동안 시작된 장애 5건'&&await text('.ew-pb .ew-center-task-heading>.ew-pb-under')==='진행 중 3 실패 1');
  ok('기간 7일: 시스템별(같은 수면 진행 중, 그다음 제품의 순서)',await list(1)==='EMS 2 진행 중 1 실패 1, FDC 2 진행 중 1 판정 필요 1, APC 1 진행 중 1',await list(1));
  ok('기간 7일: 공장별, 41일 전에 시작해 아직 진행 중인 장애도 줄에 남음',await list(2)==='3공장 3 진행 중 1 실패 1, 1공장 1 진행 중 1 판정 필요 1, 2공장 1 진행 중 1',await list(2));
  ok('기간 7일: 목록 머리와 아래 한 줄도 7일',await quiet(1)==='7일 동안 장애 없음: EGIS, EPT'&&await quiet(2)==='7일 동안 장애 없음: 4공장'&&/7일 동안 시작된 장애/.test(await text('.ew-pb-head')));
  await page.click('.ew-in-period [data-days="90"]');
  ok('기간 90일: 19건, 장애가 하나뿐인 EGIS와 4공장도 줄로',await text('.ew-pb .ew-center-task-heading h3')==='90일 동안 시작된 장애 19건'&&await list(1)==='EMS 8 진행 중 1 실패 1, FDC 6 진행 중 1 판정 필요 1, APC 4 진행 중 1, EGIS 1'&&await list(2)==='3공장 8 진행 중 1 실패 1, 2공장 6 진행 중 1, 1공장 4 진행 중 1 판정 필요 1, 4공장 1'&&await quiet(1)==='90일 동안 장애 없음: EPT'&&await quiet(2)==='',[await list(1),await list(2)]);
  await names('기간 90일');await fits('기간 90일');
  await page.focus('.ew-in-period [data-days="30"]');await page.keyboard.press('Enter');
  ok('키보드: 기간 단추에서 Enter로 30일, 초점 표시가 보임',await page.getAttribute('[data-days="30"]','aria-pressed')==='true'&&await page.evaluate(()=>{const s=getComputedStyle(document.activeElement);return document.activeElement.dataset.days==='30'&&s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2;}));

  // ---- the other tabs: left empty in this mock
  await page.click('.ew-db>.ew-tabs>[data-tab=ops]');
  ok('운영 탭: 눌림, 초점은 탭에, 시안 표시로 비워 둠',await sid()==='빈 탭'&&await page.getAttribute('[data-tab=ops]','aria-pressed')==='true'&&(await focused())==='BUTTON:ops'&&/시안 · 운영 탭은 나중에 설계합니다/.test(await text('.ew-pb .mk-note'))&&await count('.ew-pb .ew-pb-card')===0&&await count('.ew-in-period')===0);
  await page.click('.ew-db>.ew-tabs>[data-tab=setup]');
  ok('셋업 탭: 27번 3판에 있다고 시안 표시',/시안 · 셋업 탭은 목업 27번 3판에 그렸습니다/.test(await text('.ew-pb .mk-note'))&&await page.evaluate(()=>getComputedStyle(document.querySelector('.mk-note')).borderStyle==='dashed'));
  await page.focus('[data-tab=incident]');await page.keyboard.press('Enter');
  ok('키보드: 탭에서 Enter로 장애대응, 기간은 고른 그대로',await sid()==='IN1'&&await page.getAttribute('[data-days="30"]','aria-pressed')==='true'&&await page.evaluate(()=>document.activeElement.dataset.tab==='incident'));

  // ---- IN2 · a system's line: the incidents there
  await page.evaluate(()=>{document.querySelector('#ees-work-content').scrollTop=1e5;});
  const home=await page.evaluate(()=>document.querySelector('#ees-work-content').scrollTop);
  await page.click('.ew-in-lists>div:nth-child(1) [data-scope-key=EMS]');
  ok('IN2: 시스템 줄을 누르면 그 시스템의 장애, 제목으로 초점, 탭은 없음',await sid()==='IN2'&&await text('#ees-work-panel h2')==='전체 공장 · EMS'&&(await focused())==='H2:'&&await count('.ew-db>.ew-tabs')===0);
  ok('IN2: 경로는 대시보드 · 장애대응으로 돌아감',await text('.ew-center-breadcrumb .ew-run-back')==='대시보드 · 장애대응');
  ok('IN2: 기간 단추는 같은 자리(제목 아래 맨 위), 고른 30일 그대로',await count('.ew-pb>.ew-in-tools:first-child')===1&&await page.getAttribute('[data-days="30"]','aria-pressed')==='true');
  ok('IN2: 진행 중인 장애가 먼저, 그다음 기간 안에 시작해 닫은 장애',(await texts('.ew-pb h3')).join('|')==='진행 중인 장애 1|30일 동안 시작해 닫은 장애 5');
  ok('IN2: 진행 중인 장애: 어디, 지금 단계, 실패, 며칠 전 시작',(await incidents('.ew-pb>section:nth-of-type(1)')).join(' ; ')==='설비 알람 장애 대응 / 3공장 · 원인 조치 단계 2/4 실패 / 2일 전 시작',await incidents('.ew-pb>section:nth-of-type(1)'));
  ok('IN2: 닫은 장애: 최근 것부터, 완료와 취소',(await incidents('.ew-pb>section:nth-of-type(2)')).join(' ; ')==='설비 알람 장애 대응 / 3공장 · 완료 / 5일 전 시작 ; 인터페이스 장애 대응 / 1공장 · 완료 / 9일 전 시작 ; 설비 알람 장애 대응 / 3공장 · 완료 / 12일 전 시작 ; 설비 알람 장애 대응 / 2공장 · 취소 / 18일 전 시작 ; 인터페이스 장애 대응 / 3공장 · 완료 / 26일 전 시작',await incidents('.ew-pb>section:nth-of-type(2)'));
  ok('IN2: 진행 중 수는 IN1의 줄과 같음(EMS 진행 중 1, 30일 동안 6건 = 진행 중 1 + 닫은 5)',await count('.ew-pb>section:nth-of-type(1) .ew-pb-row')===1&&await count('.ew-pb>section:nth-of-type(2) .ew-pb-row')===5);
  await fits('IN2');await pressable('IN2');await tight('IN2');await shot('IN2');
  await page.click('.ew-in-period [data-days="7"]');
  ok('IN2: 기간을 바꾸면 닫은 장애만 바뀜(7일: 1건), 범위는 그대로',await text('#ees-work-panel h2')==='전체 공장 · EMS'&&(await texts('.ew-pb h3')).join('|')==='진행 중인 장애 1|7일 동안 시작해 닫은 장애 1');
  await page.click('.ew-pb-row .ew-pb-line');
  ok('IN2: 장애 줄을 누르면 업무 화면으로 간다는 시안 알림',await page.isVisible('#mock-toast')&&/업무 화면/.test(await text('#mock-toast')));
  await page.click('[data-scope-clear]');
  const back=await page.evaluate(()=>document.querySelector('#ees-work-content').scrollTop);
  ok('경로를 누르면 장애대응 탭으로, 보던 자리로, 기간은 고른 그대로',await sid()==='IN1'&&await page.getAttribute('[data-tab=incident]','aria-pressed')==='true'&&await page.getAttribute('[data-days="7"]','aria-pressed')==='true'&&Math.abs(back-home)<=48,{home,back});
  await page.click('.ew-in-period [data-days="30"]');
  await page.click('.ew-in-lists>div:nth-child(1) [data-scope-key=APC]');
  ok('IN2: APC는 41일 전에 시작해 아직 진행 중인 장애가 기간과 상관없이 보임',(await incidents('.ew-pb>section:nth-of-type(1)')).join(' ; ')==='모델 적용 장애 대응 / 2공장 · 복구 확인 단계 3/4 / 41일 전 시작'&&await text('.ew-pb>section:nth-of-type(2) h3')==='30일 동안 시작해 닫은 장애 3');
  await page.click('[data-scope-clear]');
  await page.click('.ew-in-lists>div:nth-child(2) [data-scope-key=f1]');
  ok('IN2: 공장 줄은 그 공장의 장애, 줄 아래는 시스템',await text('#ees-work-panel h2')==='1공장 · 전체 시스템'&&(await incidents('.ew-pb>section:nth-of-type(1)')).join(' ; ')==='데이터 수집 장애 대응 / FDC · 접수·영향 확인 단계 1/4 판정 필요 1 / 1일 전 시작'&&(await incidents('.ew-pb>section:nth-of-type(2)')).join(' ; ')==='인터페이스 장애 대응 / EMS · 완료 / 9일 전 시작 ; 데이터 수집 장애 대응 / FDC · 완료 / 28일 전 시작');
  await page.click('[data-scope-clear]');

  // ---- the keyboard
  await page.focus('.ew-in-lists>div:nth-child(2) [data-scope-key=f3]');await page.keyboard.press('Enter');
  ok('키보드: 목록 줄에서 Enter로 들어감, 제목의 초점 표시는 2px',await text('#ees-work-panel h2')==='3공장 · 전체 시스템'&&await page.evaluate(()=>document.activeElement.tagName==='H2'&&parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=2));
  await page.focus('.ew-pb-row .ew-pb-line');await page.keyboard.press('Enter');
  ok('키보드: 장애 줄에서 Enter로 업무 화면 알림, 초점 표시가 보임',/업무 화면/.test(await text('#mock-toast'))&&await page.evaluate(()=>{const s=getComputedStyle(document.activeElement);return s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2;}));

  // ---- the rest
  if(wide){
   await page.click('#ees-work-entry [data-home]');ok('왼쪽 메뉴의 대시보드를 누르면 장애대응 탭 처음으로(이 시안의 시작)',await sid()==='IN1'&&await text('#ees-work-panel h2')==='대시보드');
   await page.click('#ees-work-entry .ew-mode [data-mode=work]');ok('왼쪽 메뉴의 업무·워크스페이스는 이번 시안에서 다루지 않는다고 알림',/다루지 않습니다/.test(await text('#mock-toast')));
  }
  await step('IN1');
  await page.click('[data-refresh]');
  ok('새로 고침은 시안 알림',/시안/.test(await text('#mock-toast')));
  for(const id of ['IN1','IN2']){await step(id);ok(`화면 바로 보기 ${id}`,await sid()===id);}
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
