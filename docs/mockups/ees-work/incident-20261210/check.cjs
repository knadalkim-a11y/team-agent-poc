// Browser check of design mock 28 (대시보드 · 장애대응 탭), revision 2. Walks the mock from its first screen to the end
// at five window sizes and writes the captures and a report. The mock is one local HTML file.
//
//   node docs/mockups/ees-work/incident-20261210/check.cjs [mock.html] [captures dir] [report.json]
//
// Defaults: the built mock beside this folder, this folder for the captures, and
// evals/artifacts/incident-20261210/validation-report.json for the report. Needs Playwright with Chromium.
// Revision 1 of this script (the counts by system and by factory) is in commit bfe0bbc.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const ROOT=path.resolve(__dirname,'../../../..');
const FILE=path.resolve(process.argv[2]||path.join(__dirname,'../design-mock-28-incident.html'));
const OUT=path.resolve(process.argv[3]||__dirname);
const REPORT=path.resolve(process.argv[4]||path.join(ROOT,'evals/artifacts/incident-20261210/validation-report.json'));
const SIZES=[[1920,1080],[1440,900],[1366,768],[900,800],[420,800]];
// which screens are kept as pictures, by window width
const SHOTS={1920:['IN1','IN2','IN3'],1440:['IN1'],1366:['IN1','IN2'],420:['IN1','IN2']};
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
  const focused=()=>page.evaluate(()=>{const a=document.activeElement,d=a?a.dataset:{};return a?a.tagName+':'+(d.tab||d.days||d.expand||''):'';});
  // the lines of one card as "name / under / time", the card found by its name
  const lines=label=>page.$$eval(`.ew-pb-card[aria-label="${label}"] .ew-pb-line`,ls=>ls.map(l=>{const t=q=>window.__words(l.querySelector(q));return `${t('.ew-pb-name>strong')} / ${t('.ew-pb-under')} / ${t('.ew-in-when')}`.trim();}));
  const subs=id=>page.$$eval(`#in-sub-${id} .ew-pb-line`,ls=>ls.map(l=>{const t=q=>window.__words(l.querySelector(q));return `${t('.ew-pb-name>strong')} / ${t('.ew-pb-under')} / ${t('.ew-in-when')}`.trim();}));
  const h3s=()=>texts('.ew-pb h3');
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
  // every button of the panel can be named and is tall enough to press
  const pressable=async label=>{
   const bad=await page.evaluate(()=>[...document.querySelectorAll('#ees-work-panel button')].filter(b=>{const r=b.getBoundingClientRect();if(!r.width)return false;const name=(b.getAttribute('aria-label')||b.textContent||'').trim();return !name||r.height<28;}).map(b=>`${b.className}:${Math.round(b.getBoundingClientRect().height)}`).slice(0,5));
   ok(`${label}: 단추마다 이름이 있고 높이 28px 이상`,!bad.length,bad);
  };
  // lines of one card touch each other: no band between them
  const tight=async label=>ok(`${label}: 줄 사이에 빈 띠가 없음`,await page.evaluate(()=>[...document.querySelectorAll('.ew-pb-card')].every(card=>{const r=[...card.querySelectorAll(':scope>.ew-pb-row')].map(e=>e.getBoundingClientRect());return r.every((b,i)=>!i||Math.abs(b.top-r[i-1].bottom)<=1.5);})));
  // a name is never cut short
  const names=async label=>ok(`${label}: 이름이 잘리지 않음`,await page.evaluate(()=>[...document.querySelectorAll('.ew-in-line .ew-pb-name>strong')].every(e=>e.scrollWidth<=e.clientWidth+1)));
  // the same kind of thing in the same place: in every card the time ends on one line and the way on (› or ▾) sits on
  // one line, whatever the line is (an incident, a check, a factory under a check, a procedure)
  const places=async label=>{
   const r=await page.evaluate(()=>[...document.querySelectorAll('.ew-pb-card')].map(card=>{
    const ls=[...card.querySelectorAll('.ew-pb-line')];
    const when=new Set(ls.map(l=>l.querySelector('.ew-in-when')).filter(e=>e&&e.textContent).map(e=>Math.round(e.getBoundingClientRect().right)));
    const way=new Set(ls.map(l=>Math.round(l.lastElementChild.getBoundingClientRect().right)));
    return {card:card.getAttribute('aria-label'),when:[...when],way:[...way]};
   }));
   ok(`${label}: 카드마다 시각의 끝과 › ▾ 자리가 한 세로선`,r.every(c=>c.when.length<=1&&c.way.length===1),r);
   // the small text or, when a line has none, its mark starts on one line per card (factory lines on their own indented one)
   const u=await page.evaluate(()=>[...document.querySelectorAll('.ew-pb-card')].map(card=>{
    const at=sel=>[...new Set([...card.querySelectorAll(sel)].map(e=>[...e.children].find(c=>c.textContent.trim())).filter(Boolean).map(e=>Math.round(e.getBoundingClientRect().left)))];
    return {card:card.getAttribute('aria-label'),lines:at('.ew-pb-line:not(.ew-in-sub) .ew-pb-under'),subs:at('.ew-in-sub .ew-pb-under')};
   }));
   ok(`${label}: 카드마다 줄 아래 글자(없으면 표시)의 시작이 한 세로선`,u.every(c=>c.lines.length<=1&&c.subs.length<=1),u);
  };

  // ---- the strip above the mock
  ok('시안 표시: 2판, 저장·실행 안 됨, 화면 번호',/시안 2 · 저장·실행 안 됨/.test(await text('#mock-badge'))&&await sid()==='IN1');
  ok('안내 줄 맨 앞에 제품에 없는 값(대응·예방 구분)',/^제품에 없는 값 장애대응 절차의 ‘대응·예방’ 구분/.test(await text('#mock-step-text')));
  ok('CSP: 바깥 자원을 부르지 않음',await page.evaluate(()=>/default-src 'none'/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]').content)));
  ok('안내 줄이 화면 높이의 1/5을 넘지 않음',await page.evaluate(h=>document.querySelector('#mock-guide').getBoundingClientRect().height<=h/5,h));
  ok('화면 바로 보기 단추 3개',await count('#mock-guide [data-step]')===3);
  ok('기한·일정·담당에 관한 말이 화면에 없음',await page.evaluate(()=>!/기한|일정|지남|남음|손볼|담당/.test(document.querySelector('#ees-work-panel').innerText)));

  // ---- the left menu · the frame of mock 27 revision 3
  if(wide){
   const modes=await page.$$eval('#ees-work-entry .ew-mode>button',bs=>bs.map(b=>{const r=b.getBoundingClientRect();return {name:b.getAttribute('aria-label'),on:b.getAttribute('aria-pressed'),top:Math.round(r.top),left:r.left,right:r.right,fits:b.scrollWidth<=b.clientWidth+1};}));
   const box=await page.evaluate(()=>{const r=document.querySelector('#ees-work-entry .ew-mode').getBoundingClientRect();return {left:r.left,right:r.right};});
   ok('왼쪽 메뉴: 모드 단추 셋(업무, 워크스페이스, 대시보드), 대시보드가 눌림',modes.map(m=>m.name+':'+m.on).join('|')==='업무:false|워크스페이스:false|대시보드:true',modes);
   ok('왼쪽 메뉴: 대시보드에서는 작업 위치·실행 기록·업무 목록이 없음',await count('#ees-work-entry .ew-scope-wrap')===0&&await count('#ees-work-entry .ew-nav-links')===0&&await count('#ees-work-entry .ew-workflows')===0);
   ok('왼쪽 메뉴: 폭 1440 미만이면 그림만 남김',(await page.getAttribute('.fu-side','data-compact'))===String(w<1440));
   if(w>=1440)ok('왼쪽 메뉴: 모드 단추 셋이 한 줄에, 글자가 잘리지 않음, 틀 밖으로 나가지 않음',new Set(modes.map(m=>m.top)).size===1&&modes.every(m=>m.fits&&m.left>=box.left-0.5&&m.right<=box.right+0.5),modes);
   else ok('접힌 메뉴: 모드 단추 셋이 세로로, 그림이 보임',new Set(modes.map(m=>m.top)).size===3&&await page.evaluate(()=>[...document.querySelectorAll('#ees-work-entry .ew-mode>button>:is(.ew-icon,svg)')].every(e=>getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().width>0)),modes);
   ok('위쪽 막대의 이름이 대시보드',await text('.fu-top strong')==='대시보드');
  }else ok('좁은 창: 왼쪽 메뉴와 대화를 빼고 업무 화면만',!(await page.isVisible('.fu-side'))&&!(await page.isVisible('.fu-chat')));

  // ---- IN1 · the 장애대응 tab: open incidents, the 예방 checks and the 대응 procedures, past incidents
  ok('IN1: 제목, 범위(모든 공장·시스템), 기준 시각',await text('#ees-work-panel h2')==='대시보드'&&await text('.ew-center-scope')==='전체 공장 · 전체 시스템 · 12. 1.(화) 09:00 기준');
  ok('IN1: 탭 셋(셋업, 운영, 장애대응), 장애대응이 눌림',(await texts('.ew-db>.ew-tabs>button')).join('|')==='셋업|운영|장애대응'&&(await page.$$eval('.ew-db>.ew-tabs>button',bs=>bs.map(b=>b.getAttribute('aria-pressed')))).join('|')==='false|false|true');
  ok('IN1: 묶음 순서(진행 중인 장애, 장애 예방 점검, 장애 대응 절차, 지난 장애)',(await h3s()).join('|')==='진행 중인 장애 1|장애 예방 점검 4|장애 대응 절차 6|지난 장애 1',await h3s());
  ok('IN1: 진행 중인 장애는 대응 절차의 업무만(실패한 예방 점검은 장애가 아님): 어디, 시스템, 지금 단계, 실패, 며칠 전 시작',(await lines('진행 중인 장애')).join(' ; ')==='설비 알람 장애 대응 / 3공장 · EMS · 원인 조치 단계 2/4 실패 / 2일 전 시작',await lines('진행 중인 장애'));
  ok('IN1: 예방 점검은 표시가 있는 것부터(실패, 판정 필요, 확인 기록 없음), 그다음 오래된 확인',(await lines('장애 예방 점검')).join(' ; ')==='서버 AMS 켜짐 확인 / COMMON · 공장 4곳 실패 1곳 / 오늘~1일 전 확인 ; 수집 서버 디스크 여유 확인 / EMS · 공장 4곳 판정 필요 1곳 / 2~6일 전 확인 ; 모델 서버 상태 확인 / APC · 시스템 공통 확인 기록 없음 / ; 인터페이스 대기열 확인 / FDC · 시스템 공통 / 15일 전 확인',await lines('장애 예방 점검'));
  ok('IN1: 대응 절차는 쓸 수 없는 것부터(도구 연결 전, 미게시), 그다음 제품의 순서',(await lines('장애 대응 절차')).join(' ; ')==='인터페이스 장애 대응 / EMS 도구 연결 전 / ; 모델 적용 장애 대응 / APC 미게시 / ; 설비 알람 장애 대응 / EMS / ; 데이터 수집 장애 대응 / FDC / ; 측정 데이터 연동 장애 대응 / EPT / ; DB 서버 장애 대응 / COMMON · 시스템 공통 /',await lines('장애 대응 절차'));
  ok('IN1: 절차가 없는 시스템은 목록 아래 한 줄(COMMON 포함 여섯 시스템 기준)',(await texts('.ew-in-lists .ew-pb-quiet')).join('|')==='예방 점검 없음: EGIS, EPT|대응 절차 없음: EGIS');
  ok('IN1: 지난 장애는 기간 안에 시작해 닫은 것(30일: 1건)',(await lines('지난 장애')).join(' ; ')==='인터페이스 장애 대응 / 1공장 · EMS · 완료 / 12일 전 시작');
  ok('IN1: 기간 단추 셋(7일, 30일, 90일)은 지난 장애 제목 옆에만, 처음은 30일',await count('.ew-in-period')===1&&await count('.ew-pb>section:last-child .ew-center-task-heading>.ew-in-period')===1&&(await texts('.ew-in-period>button')).join('|')==='7일|30일|90일'&&(await page.$$eval('.ew-in-period>button',bs=>bs.map(b=>b.getAttribute('aria-pressed')))).join('|')==='false|true|false'&&await page.getAttribute('.ew-in-period','role')==='group');
  ok('IN1: 기간 단추는 제품의 나눔 단추 값(바탕 회색, 눌린 것만 흰 바탕)',await page.evaluate(()=>{const g=getComputedStyle(document.querySelector('.ew-in-period')).backgroundColor,b=[...document.querySelectorAll('.ew-in-period>button')].map(e=>getComputedStyle(e).backgroundColor);return g!=='rgba(0, 0, 0, 0)'&&b.join('|')==='rgba(0, 0, 0, 0)|rgb(255, 255, 255)|rgba(0, 0, 0, 0)';}));
  ok('IN1: 공장마다 하는 점검은 이 자리에서 펼치는 줄(아래 화살표, 닫힘), 시스템 공통 점검과 절차·장애는 다른 화면으로 가는 줄(오른쪽 화살표)',await page.evaluate(()=>{const folds=[...document.querySelectorAll('.ew-pb-card[aria-label="장애 예방 점검"] [data-expand]')];const goes=[...document.querySelectorAll('[data-open-work],[data-open-check],[data-open-procedure]')];const down=folds.map(b=>b.lastElementChild),right=goes.map(b=>b.lastElementChild);return folds.map(b=>b.dataset.expand).join()==='q1,q2'&&folds.every(b=>b.getAttribute('aria-expanded')==='false')&&down.every(i=>i.tagName==='IMG'&&i.classList.contains('ew-in-fold')&&i.src===down[0].src&&getComputedStyle(i).transform==='none')&&goes.length===9&&right.every(i=>i.tagName==='IMG'&&!i.classList.contains('ew-in-fold')&&i.src===right[0].src)&&down[0].src!==right[0].src;}));
  ok('IN1: 확인 기록이 없는 시스템 공통 점검은 갈 곳이 없어 단추가 아님',await page.evaluate(()=>{const l=[...document.querySelectorAll('.ew-pb-card[aria-label="장애 예방 점검"] .ew-pb-line')].find(e=>/모델 서버 상태 확인/.test(e.textContent));return l.tagName==='DIV'&&!l.lastElementChild.getAttribute('src');}));
  ok('IN1: 실패 점만 고리가 있어 모양으로도 구분',await page.evaluate(()=>{const ring=k=>getComputedStyle(document.querySelector(`.ew-pb-mark[data-kind=${k}]>.ew-vd-dot`)).outlineStyle;return ring('failed')==='solid'&&ring('attention')==='none';}));
  ok('IN1: 자리가 넉넉하면(720px 이상) 예방 점검과 대응 절차가 나란히, 아니면 위아래',await page.evaluate(()=>{const pb=document.querySelector('.ew-pb'),[a,b]=[...document.querySelectorAll('.ew-in-lists>div')].map(e=>e.getBoundingClientRect());return pb.clientWidth>=720?Math.abs(a.top-b.top)<1&&b.left>a.right:b.top>a.bottom;}));
  ok('IN1: 줄마다 읽는 이름이 있음(무엇이 어떤지 말로)',(await page.getAttribute('[data-expand=q1]','aria-label'))==='서버 AMS 켜짐 확인, COMMON · 공장 4곳, 실패 1곳, 오늘~1일 전 확인');
  if(h>=768&&wide)ok('IN1: 노트북 크기에서도 예방 점검의 첫 줄이 첫 화면에 걸림',await page.evaluate(()=>document.querySelector('[data-expand=q1]').getBoundingClientRect().bottom<document.querySelector('#ees-work-content').getBoundingClientRect().bottom));
  await names('IN1');await fits('IN1');await pressable('IN1');await tight('IN1');await places('IN1');await shot('IN1');

  // ---- the time of past incidents
  await page.click('.ew-in-period [data-days="7"]');
  ok('기간 7일: 눌림, 초점은 그 단추에, 닫은 장애 없음 한 줄',await page.getAttribute('[data-days="7"]','aria-pressed')==='true'&&(await focused())==='BUTTON:7'&&await text('.ew-pb>section:last-child h3')==='지난 장애 0'&&await text('.ew-pb-card[aria-label="지난 장애"]>.ew-pb-quiet')==='7일 동안 시작해 닫은 장애 없음');
  ok('기간 7일: 진행 중인 장애와 예방 점검·대응 절차는 그대로',(await h3s()).join('|')==='진행 중인 장애 1|장애 예방 점검 4|장애 대응 절차 6|지난 장애 0');
  await page.click('.ew-in-period [data-days="90"]');
  ok('기간 90일: 최근 것부터, 완료와 취소, 시스템 공통으로 연 장애',(await lines('지난 장애')).join(' ; ')==='인터페이스 장애 대응 / 1공장 · EMS · 완료 / 12일 전 시작 ; 데이터 수집 장애 대응 / 2공장 · FDC · 완료 / 41일 전 시작 ; DB 서버 장애 대응 / 시스템 공통 · COMMON · 취소 / 70일 전 시작',await lines('지난 장애'));
  await fits('기간 90일');await places('기간 90일');
  await page.focus('.ew-in-period [data-days="30"]');await page.keyboard.press('Enter');
  ok('키보드: 기간 단추에서 Enter로 30일, 초점 표시가 보임',await page.getAttribute('[data-days="30"]','aria-pressed')==='true'&&await page.evaluate(()=>{const s=getComputedStyle(document.activeElement);return document.activeElement.dataset.days==='30'&&s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2;}));

  // ---- IN2 · a per-factory check opened where it is
  await page.click('[data-expand=q1]');
  ok('IN2: 점검 줄을 누르면 그 자리에서 펼침, 초점은 그 줄에, 화살표가 위로',await sid()==='IN2'&&await page.getAttribute('[data-expand=q1]','aria-expanded')==='true'&&(await focused())==='BUTTON:q1'&&await page.evaluate(()=>getComputedStyle(document.querySelector('[data-expand=q1]>.ew-in-fold')).transform!=='none'));
  ok('IN2: 공장마다 마지막 확인(완료, 적용 제외, 진행 중의 실패, 확인 기록 없음)',(await subs('q1')).join(' ; ')==='1공장 / 완료 / 1일 전 확인 ; 2공장 / 완료 · 적용 제외 1 / 1일 전 확인 ; 3공장 / 진행 중 실패 / 오늘 확인 ; 4공장 / 확인 기록 없음 /',await subs('q1'));
  ok('IN2: 펼친 줄은 aria-controls로 공장 목록을 가리키고, 공장 줄은 들여 씀',await page.getAttribute('[data-expand=q1]','aria-controls')==='in-sub-q1'&&await page.evaluate(()=>{const a=document.querySelector('[data-expand=q1] .ew-pb-name').getBoundingClientRect().left,b=document.querySelector('#in-sub-q1 .ew-pb-name').getBoundingClientRect().left;return b-a>=16;}));
  ok('IN2: 확인 기록이 없는 공장은 갈 곳이 없어 단추가 아님',(await page.$$eval('#in-sub-q1 .ew-pb-line',ls=>ls.map(l=>l.tagName))).join()==='BUTTON,BUTTON,BUTTON,DIV');
  ok('IN2: 진행 중인 장애는 그대로 1(실패한 3공장 점검은 장애로 세지 않음)',await text('.ew-pb>section:first-child h3')==='진행 중인 장애 1');
  await names('IN2');await fits('IN2');await pressable('IN2');await tight('IN2');await places('IN2');await shot('IN2');
  await page.click('#in-sub-q1 [data-open-check="q1:f3"]');
  ok('IN2: 공장 줄을 누르면 그 점검의 업무 화면으로 간다는 시안 알림',await page.isVisible('#mock-toast')&&/점검의 마지막 업무 화면/.test(await text('#mock-toast')));
  await page.focus('[data-expand=q2]');await page.keyboard.press('Enter');
  ok('키보드: 다른 점검 줄에서 Enter로 펼침, 앞서 펼친 것도 그대로, 초점 표시가 보임',await page.getAttribute('[data-expand=q2]','aria-expanded')==='true'&&await page.getAttribute('[data-expand=q1]','aria-expanded')==='true'&&await page.evaluate(()=>{const s=getComputedStyle(document.activeElement);return document.activeElement.dataset.expand==='q2'&&s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2;}));
  ok('IN2: 판정을 기다리는 공장',(await subs('q2')).map(x=>x.split(' / ')[1]).join('|')==='완료|진행 중 판정 필요 1|완료|완료',await subs('q2'));
  await page.click('[data-expand=q1]');await page.click('[data-expand=q2]');
  ok('다시 누르면 접힘, IN1로',await sid()==='IN1'&&await count('.ew-in-subs')===0);

  // ---- the other lines go elsewhere
  await page.click('[data-open-work=i1]');
  ok('진행 중인 장애 줄: 업무 화면으로 간다는 시안 알림',/이 장애의 업무 화면/.test(await text('#mock-toast')));
  await page.click('[data-open-procedure=r3]');
  ok('대응 절차 줄: 워크스페이스에서 그 절차를 연다는 시안 알림',/워크스페이스에서 이 절차/.test(await text('#mock-toast')));
  await page.click('[data-open-check=q3]');
  ok('시스템 공통 점검 줄: 마지막 업무 화면으로 간다는 시안 알림',/점검의 마지막 업무 화면/.test(await text('#mock-toast')));

  // ---- IN3 · no open incident
  await step('IN3');
  ok('IN3: 진행 중인 장애가 없으면 그 묶음이 없고 예방 점검부터',await sid()==='IN3'&&(await h3s()).join('|')==='장애 예방 점검 4|장애 대응 절차 6|지난 장애 1'&&await count('.ew-pb-card[aria-label="진행 중인 장애"]')===0);
  await fits('IN3');await places('IN3');await shot('IN3');

  // ---- the other tabs: left empty in this mock
  await step('IN1');
  await page.click('.ew-db>.ew-tabs>[data-tab=ops]');
  ok('운영 탭: 눌림, 초점은 탭에, 시안 표시로 비워 둠',await sid()==='빈 탭'&&await page.getAttribute('[data-tab=ops]','aria-pressed')==='true'&&(await focused())==='BUTTON:ops'&&/시안 · 운영 탭은 나중에 설계합니다/.test(await text('.ew-pb .mk-note'))&&await count('.ew-pb .ew-pb-card')===0&&await count('.ew-in-period')===0);
  await page.click('.ew-db>.ew-tabs>[data-tab=setup]');
  ok('셋업 탭: 27번 3판에 있다고 시안 표시',/시안 · 셋업 탭은 목업 27번 3판에 그렸습니다/.test(await text('.ew-pb .mk-note'))&&await page.evaluate(()=>getComputedStyle(document.querySelector('.mk-note')).borderStyle==='dashed'));
  await page.focus('[data-tab=incident]');await page.keyboard.press('Enter');
  ok('키보드: 탭에서 Enter로 장애대응',await sid()==='IN1'&&await page.evaluate(()=>document.activeElement.dataset.tab==='incident'));

  // ---- the rest
  if(wide){
   await page.click('#ees-work-entry [data-home]');ok('왼쪽 메뉴의 대시보드를 누르면 장애대응 탭 처음으로(이 시안의 시작)',await sid()==='IN1'&&await text('#ees-work-panel h2')==='대시보드');
   await page.click('#ees-work-entry .ew-mode [data-mode=work]');ok('왼쪽 메뉴의 업무·워크스페이스는 이번 시안에서 다루지 않는다고 알림',/다루지 않습니다/.test(await text('#mock-toast')));
  }
  await page.click('[data-refresh]');
  ok('새로 고침은 시안 알림',/시안/.test(await text('#mock-toast')));
  for(const id of ['IN1','IN2','IN3']){await step(id);ok(`화면 바로 보기 ${id}`,await sid()===id);}
  ok('같은 id가 두 번 쓰이지 않음',await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length;}));
  await page.close();
 }
 await browser.close();
 const failed=checks.filter(c=>!c.pass);
 const clean=!problems.pageErrors.length&&!problems.consoleErrors.length&&!problems.requests.length;
 fs.mkdirSync(path.dirname(REPORT),{recursive:true});
 fs.writeFileSync(REPORT,JSON.stringify({file:path.basename(FILE),revision:2,sizes:SIZES.map(s=>s.join('x')),checks:checks.length,passed:checks.length-failed.length,failed,problems,names:checks.map(c=>c.name)},null,1)+'\n');
 console.log(`${checks.length-failed.length}/${checks.length}`,clean?'no page errors':JSON.stringify(problems));
 for(const f of failed)console.log('FAIL',f.name,JSON.stringify(f.detail));
 process.exit(failed.length||!clean?1:0);
})();
