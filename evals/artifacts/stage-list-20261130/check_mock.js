// Browser check of design mock 24, revision 1 (the stage list of a procedure's first screen on the work side):
// walks the flow from opening the procedure to finishing the round, at wide and narrow windows, and checks what shows.
// usage: node check_mock.js MOCK.html REPORT.json [SHOTDIR] [REPO]
//   REPO (the repository root) adds a comparison of the mock's stage screen with what the product code draws.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const [file, reportPath, shotDir, repo] = process.argv.slice(2);
const results = []; let current = '';
const check = (name, ok, detail) => { results.push({ size: current, name, ok: !!ok, detail: detail === undefined ? '' : String(detail) }); };
const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const ACCENT = 'rgb(43, 95, 168)', P = '#ees-work-panel ';

async function run(browser, width, height) {
  current = width + 'x' + height;
  const wide = width >= 1000, page = await browser.newPage({ viewport: { width, height } });
  const errors = [], requests = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) requests.push(r.url()); });
  await page.goto('file://' + path.resolve(file)); await page.evaluate(() => document.fonts.ready);
  const show = async id => { await page.evaluate(s => window.mockShow(s), id); await page.waitForTimeout(80); };
  const state = () => page.evaluate(() => window.mockState());
  const text = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
  const count = sel => page.locator(sel).count();
  const css = (sel, prop) => page.evaluate(([s, p]) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[p] : null; }, [sel, prop]);
  const box = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, sel);
  const badge = async () => (await text('#mock-badge')).split(' · ').pop();
  const focused = () => page.evaluate(() => { const e = document.activeElement; return e ? (e.getAttribute('aria-label') || e.textContent.replace(/\s+/g, ' ').trim()) : ''; });
  const note = () => text('#mock-note');
  const click = async sel => { await page.locator(sel).first().click(); await page.waitForTimeout(60); };
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#ees-work-panel .ew-overview-stage-row')].map(row => { const b = row.querySelector('.ew-operation-stage'), r = row.getBoundingClientRect(), n = row.querySelector('.ew-center-task-number'); return { state: row.dataset.stageState, current: row.dataset.current === 'true', tag: b.tagName, action: b.dataset.action, node: b.dataset.nodeId, number: n.textContent, numberBg: getComputedStyle(n).backgroundColor, name: row.querySelector('strong').textContent, line: (row.querySelector('small') || { textContent: '' }).textContent, right: row.querySelector('.ew-overview-stage-state').textContent.replace(/\s+/g, ' ').trim(), marks: [...row.querySelectorAll('.ew-overview-mark')].map(m => m.textContent), dot: !!row.querySelector('.ew-vd-dot[data-verdict=ok]'), h: Math.round(r.height), buttons: row.querySelectorAll('button').length }; }));
  const overflow = () => page.evaluate(() => { const c = document.querySelector('#ees-work-content'), d = document.documentElement; return { page: d.scrollWidth - d.clientWidth, panel: c.scrollWidth - c.clientWidth, cut: [...c.querySelectorAll('strong,small,h2,h3,p,span,button')].filter(e => e.scrollWidth - e.clientWidth > 1 && getComputedStyle(e).overflow !== 'visible').length }; });
  const noOverflow = async where => { const o = await overflow(); check(`${where}: nothing runs off sideways or is cut`, o.page <= 0 && o.panel <= 0 && o.cut === 0, JSON.stringify(o)); };
  const shot = async name => { if (shotDir) { await page.mouse.move(2, 2); await page.waitForTimeout(250); await page.screenshot({ path: path.join(shotDir, `${name}-${width}.png`) }); } };
  const summary = () => page.evaluate(() => { const s = document.querySelector('#ees-work-panel .ew-stage-summary'), b = s.querySelector('.ew-stage-run-button'); return { title: s.querySelector('h3').textContent, done: (s.querySelector('.ew-stage-completed') || { textContent: '' }).textContent, button: b ? b.textContent.trim() : '', disabled: b ? b.disabled : null, action: b ? b.dataset.action : '' }; });

  // ---- the strip above the screen ----
  check('the mock opens on the first screen, marked as a mock that neither saves nor runs', (await text('#mock-badge')) === '시안 1 · 저장·실행 안 됨 · SL1', await text('#mock-badge'));
  check('seven screens can be picked from the strip', (await count('#mock-guide [data-step]')) === 7);
  const startsFolded = height < 900 || !wide, folded = await page.evaluate(() => document.querySelector('#mock-guide').dataset.collapsed === 'true');
  check('on a short or narrow window the explanation starts folded, on a tall wide one it is open', folded === startsFolded, folded);
  check('folding hides the explanation only: the screen buttons stay', (await page.evaluate(() => [...document.querySelectorAll('#mock-guide [data-step]')].every(b => b.getBoundingClientRect().width > 1 && b.getBoundingClientRect().right <= innerWidth + 1))));
  await click('#mock-fold'); check('the fold button toggles the explanation', (await page.evaluate(() => document.querySelector('#mock-guide').dataset.collapsed === 'true')) !== folded);
  await click('#mock-fold');
  check('a narrow window shows the work panel alone; a wide one keeps the left menu', (await page.evaluate(() => getComputedStyle(document.querySelector('.fu-side')).display !== 'none')) === wide);

  // ---- SL1: the procedure before a round ----
  await show('SL1');
  check('SL1 title is the procedure name at the title step (24px, bold)', (await text(P + '.ew-overview-head h2')) === '방화벽 확인' && (await css(P + '.ew-overview-head h2', 'fontSize')) === '24px' && (await css(P + '.ew-overview-head h2', 'fontWeight')) === '700');
  check('SL1 purpose and place are one line each under the title; the 적용 대상 list is gone', (await text(P + '.ew-overview-purpose')) === '서버에서 OA망으로 통신이 되는지 확인합니다.' && (await text(P + '.ew-center-scope')) === '1공장 · EES' && (await count(P + '.ew-operation-context')) === 0);
  let s = await summary();
  check('SL1 list heading counts the stages and shows no progress before a round', s.title === '단계 3개' && s.done === '' && (await css(P + '.ew-stage-summary h3', 'fontSize')) === '16px', JSON.stringify(s));
  check('SL1 the one action is 시작, on', s.button === '시작' && s.disabled === false && s.action === 'overview_start');
  let list = await box(P + '.ew-operation-stages'), button = await box(P + '.ew-stage-summary .ew-stage-run-button');
  check('SL1 시작 stands at the right end of the list heading, in line with the list edge', Math.abs(button.r - list.r) <= 1 && button.b <= list.y, `${button.r} / ${list.r}`);
  check('SL1 the list is one surface like the job list (1px line, 12px corner, a light shadow)', (await css(P + '.ew-operation-stages', 'borderTopWidth')) === '1px' && (await css(P + '.ew-operation-stages', 'borderTopLeftRadius')) === '12px' && (await css(P + '.ew-operation-stages', 'boxShadow')) !== 'none');
  let r = await rows();
  check('SL1 three stage rows, numbered in order, each one button across the row', r.length === 3 && r.map(x => x.number).join('') === '123' && r.every(x => x.tag === 'BUTTON' && x.action === 'stage_open' && x.buttons === 1), JSON.stringify(r.map(x => [x.number, x.name])));
  check('SL1 a row says its name and how many jobs, nothing at the right', r.every(x => x.line === '작업 2개' && x.right === '' && !x.current), JSON.stringify(r.map(x => [x.line, x.right])));
  check('SL1 a row is as tall as a job row (56 to 58px)', r.every(x => x.h >= 56 && x.h <= 58), r.map(x => x.h).join(','));
  check('SL1 row name is 14px semi-bold, the line under it 13px', (await css(P + '.ew-overview-stage-text strong', 'fontSize')) === '14px' && (await css(P + '.ew-overview-stage-text strong', 'fontWeight')) === '600' && (await css(P + '.ew-overview-stage-text small', 'fontSize')) === '13px');
  check('SL1 numbers are joined by the rail of the job list', (await page.evaluate(() => getComputedStyle(document.querySelector('#ees-work-panel .ew-overview-stage-row'), '::before').width)) === '1px');
  check('SL1 the left menu marks this procedure', width < 1440 || (await text('#ees-work-entry [aria-current=page]')) === '방화벽 확인');
  await noOverflow('SL1'); await shot('SL1');

  // keyboard: a row is reached and opened without a mouse, and the focus line is drawn inside the row
  await page.focus(P + '.ew-operation-stage[data-node-id=s2]');
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
  check('a stage row shows a focus line inside the row', (await css(P + '.ew-operation-stage[data-node-id=s2]', 'outlineStyle')) === 'solid' && (await css(P + '.ew-operation-stage[data-node-id=s2]', 'outlineOffset')) === '-2px');
  await page.keyboard.press('Enter'); await page.waitForTimeout(60);
  check('Enter on a row opens that stage; before a round its jobs can be read and 시작 is there', (await state()).view === 'stage' && (await state()).stage === 's2' && (await summary()).button === '시작', JSON.stringify(await summary()));
  await click(P + '.ew-run-back');
  check('the procedure name above a stage goes back to the stage list, focus on the row one came from', (await state()).view === 'overview' && (await focused()).startsWith('2OA망 IP 확인'), await focused());

  // ---- the flow: 시작 opens the first stage ----
  await click(P + '[data-action=overview_start]');
  let st = await state();
  check('시작 starts the round and opens the first stage (SL2)', st.view === 'stage' && st.stage === 's1' && (await badge()) === 'SL2', JSON.stringify([st.view, st.stage]));
  check('SL2 path, title, place and the three tabs are the product\'s', (await text(P + '.ew-center-breadcrumb')).replace(/\s/g, '') === '방화벽확인›서버IP확인' && (await text(P + '.ew-vd-title h2')) === '서버 IP 확인' && (await text(P + '.ew-center-scope')) === '1공장 · EES' && (await count(P + '.ew-center-tabs button')) === 3);
  s = await summary();
  check('SL2 the stage screen as the product draws it: 작업 2개, 0 / 2 완료, 지금 실행', s.title === '작업 2개' && s.done === '0 / 2 완료' && s.button === '지금 실행' && s.disabled === false, JSON.stringify(s));
  check('SL2 focus is at the first job, on its name (not on a button that decides)', (await focused()) === '대상 서버 확인' && (await page.evaluate(() => document.activeElement.className)) === 'ew-vd-name', await focused());
  await noOverflow('SL2'); await shot('SL2');
  await click(P + '[data-stage-job=a] .ew-vd-confirm-main');
  check('적합 settles the job and focus stays on that job\'s row', (await text(P + '[data-stage-job=a] .ew-vd-pick')) === '적합' && (await summary()).done === '1 / 2 완료' && (await focused()) === '대상 서버 확인 적합', await focused());
  await click(P + '[data-stage-job=b] .ew-vd-run');
  check('실행 shows 실행 중 and cannot be pressed twice', (await text(P + '[data-stage-job=b] .ew-vd-run')) === '실행 중' && (await page.evaluate(() => document.querySelector('#ees-work-panel [data-stage-job=b] .ew-vd-run').disabled)));
  await page.waitForTimeout(900);
  s = await summary();
  check('when the stage is done the place of 지금 실행 offers 다음 단계; focus is back on the job that ran, not on 다음 단계', (await text(P + '[data-stage-job=b] .ew-vd-final')) === '실행 완료' && s.done === '2 / 2 완료' && s.button === '다음 단계' && s.action === 'stage_next' && (await focused()) === '서버 IP 조회 다시 실행', JSON.stringify(s) + ' ' + await focused());
  check('the product\'s fold of finished jobs is kept (완료 작업 1건 접기)', (await text(P + '.ew-vd-group-label')) === '완료 작업 1건 접기');
  await shot('SL2-stage-done');
  await click(P + '.ew-vd-group');
  check('folding hides the job that came out well except the tool\'s first', (await count(P + '.ew-center-task-row')) === 1 && (await text(P + '.ew-vd-group-label')) === '완료 작업 1건 더 보기');
  await click(P + '.ew-vd-group');
  await click(P + '[data-action=stage_next]');
  st = await state();
  check('다음 단계 opens the next stage with work left', st.view === 'stage' && st.stage === 's2' && (await text(P + '.ew-vd-title h2')) === 'OA망 IP 확인');

  // ---- SL3: back on the stage list in the middle of a round ----
  await click(P + '.ew-run-back');
  check('back on the stage list in the middle of a round (SL3)', (await badge()) === 'SL3');
  s = await summary(); r = await rows();
  check('SL3 heading: 단계 3개 · 1 / 3 완료, the action is 이어서 하기', s.title === '단계 3개' && s.done === '1 / 3 완료' && s.button === '이어서 하기' && s.action === 'overview_continue', JSON.stringify(s));
  check('SL3 the finished stage: a green dot and 완료', r[0].state === 'done' && r[0].right === '완료' && r[0].dot && !r[0].current, JSON.stringify(r[0]));
  check('SL3 the stage to go on with: the accent on its number, and how far it is', r[1].current && r[1].numberBg === ACCENT && r[1].right === '0 / 2 완료' && !r[0].current && !r[2].current, JSON.stringify(r[1]));
  check('SL3 a stage not begun says 0 / 2 완료 more quietly', r[2].right === '0 / 2 완료' && (await page.evaluate(() => document.querySelector('#ees-work-panel .ew-overview-stage-row:nth-child(3) .ew-vd-count').hasAttribute('data-untouched'))));
  check('SL3 every row keeps its name and job count, and a row is still one button', r.every(x => x.line === '작업 2개' && x.buttons === 1 && x.h >= 56 && x.h <= 58), r.map(x => x.h).join(','));
  check('SL3 only one number carries the accent', r.filter(x => x.numberBg === ACCENT).length === 1);
  check('SL3 the row of the stage to go on with is marked for a screen reader (aria-current=step)', (await page.evaluate(() => document.querySelector('#ees-work-panel .ew-operation-stage[data-node-id=s2]').getAttribute('aria-current'))) === 'step');
  await noOverflow('SL3');
  await show('SL3'); r = await rows();
  check('SL3 from the strip: the second stage is half done (1 / 2 완료)', r[1].right === '1 / 2 완료' && r[1].current && (await summary()).done === '1 / 3 완료');
  await shot('SL3');
  await click(P + '[data-action=overview_continue]');
  st = await state();
  check('이어서 하기 opens the stage to go on with, focus at its next job', st.view === 'stage' && st.stage === 's2' && (await focused()) === 'OA망 대역 확인', await focused());
  await click(P + '[data-stage-job=d] .ew-vd-confirm-main');
  await click(P + '[data-action=stage_next]');
  check('the last stage opens; 지금 실행 runs its tool job', (await state()).stage === 's3' && (await summary()).button === '지금 실행');
  await click(P + '[data-action=execute_scope]'); await page.waitForTimeout(900);
  await click(P + '[data-stage-job=f] .ew-vd-confirm-main');
  s = await summary();
  check('when every job is settled the stage screen offers 끝내기 (the product\'s rule)', s.button === '끝내기' && s.action === 'finish_run' && (await state()).finishable);

  // ---- SL5: everything done ----
  await click(P + '.ew-run-back');
  s = await summary(); r = await rows();
  check('SL5 the stage list: 3 / 3 완료, every stage 완료, no stage marked to go on with, 끝내기', (await badge()) === 'SL5' && s.done === '3 / 3 완료' && s.button === '끝내기' && r.every(x => x.right === '완료' && x.dot && !x.current), JSON.stringify(s));
  await noOverflow('SL5'); await shot('SL5');
  await click(P + '[data-action=finish_run]');
  s = await summary(); r = await rows();
  check('끝내기 ends the round: 시작 again, the rows clear, and the last round is said under the title', (await badge()) === 'SL1' && s.button === '시작' && s.done === '' && r.every(x => x.right === '') && /^지난 회차 · \d{4}\. \d{2}\. \d{2}\. \d{2}:\d{2} 끝남$/.test(await text(P + '.ew-last-run')), await text(P + '.ew-last-run'));
  check('after 끝내기 the focus is on the panel, not on 시작 (one more Enter starts nothing)', (await focused()) === '업무 패널', await focused());
  await page.keyboard.press('Enter'); await page.waitForTimeout(60);
  check('Enter after 끝내기 does not start a round', (await state()).runs.fw === null);
  await shot('SL1-after-finish');

  // ---- SL4: something to see to ----
  await show('SL4'); r = await rows();
  check('SL4 the stage with a failed job carries a filled amber mark in the job\'s own word', r[1].marks.join() === '실행 실패 1' && r[1].right === '실행 실패 1 0 / 2 완료' && r[0].marks.length === 0 && r[2].marks.length === 0, JSON.stringify(r[1]));
  const mark = P + '.ew-overview-mark', ratio = contrast(await css(mark, 'color'), await css(mark, 'backgroundColor'));
  check('SL4 the mark is a filled shape and its text reads at 4.5:1 or more', (await css(mark, 'backgroundColor')) !== 'rgba(0, 0, 0, 0)' && ratio >= 4.5, ratio.toFixed(2));
  check('SL4 the mark stands left of the count, on the row\'s one line of state', (await box(mark)).r <= (await box(P + '.ew-overview-stage-row:nth-child(2) .ew-vd-count')).x + 1 && r[1].h <= 58, r[1].h);
  check('SL4 the stage to go on with is still the first one with work left (the one with the failure)', r[1].current && (await summary()).button === '이어서 하기');
  await noOverflow('SL4'); await shot('SL4');
  await click(P + '.ew-operation-stage[data-node-id=s2]');
  check('SL4 inside: the product\'s words (실행 실패, 다시 실행), focus at that job', (await text(P + '[data-stage-job=c] .ew-vd-final')) === '실행 실패' && (await text(P + '[data-stage-job=c] .ew-vd-run')) === '다시 실행' && (await focused()) === 'OA망 IP 조회', await focused());
  await shot('SL4-stage');
  await click(P + '[data-stage-job=c] .ew-vd-run'); await page.waitForTimeout(900);
  await click(P + '.ew-run-back'); r = await rows();
  check('after the job is run again the mark is gone from the stage row', r[1].marks.length === 0 && r[1].right === '1 / 2 완료');

  // ---- SL6: stages without jobs (the case the user saw) ----
  await show('SL6'); s = await summary(); r = await rows();
  check('SL6 시작 is off while a stage has no job', s.button === '시작' && s.disabled === true, JSON.stringify(s));
  check('SL6 each such row carries the mark 작업 없음 and no job count', r.length === 3 && r.every(x => x.state === 'empty' && x.marks.join() === '작업 없음' && x.line === ''), JSON.stringify(r.map(x => [x.line, x.right])));
  check('SL6 one line says what to do, with the way to do it beside it', (await text(P + '.ew-overview-blocked span')) === '작업 없는 단계 3개 · 워크스페이스에서 작업을 추가해 다시 게시해야 시작됩니다' && (await text(P + '.ew-overview-blocked button')) === '워크스페이스에서 열기');
  check('SL6 the line is the product\'s warning line and stands above the heading row, where the stage screen has its tool line', (await css(P + '.ew-overview-blocked', 'backgroundColor')) === 'rgb(255, 248, 236)' && (await css(P + '.ew-overview-blocked', 'fontSize')) === '12px' && (await box(P + '.ew-overview-blocked')).b <= (await box(P + '.ew-stage-summary')).y);
  check('SL6 the turned-off 시작 says why (title) and points at the line (aria-describedby)', (await page.evaluate(() => { const b = document.querySelector('#ees-work-panel [data-action=overview_start]'); return b.title === '작업이 없는 단계가 있어 시작할 수 없습니다' && document.getElementById(b.getAttribute('aria-describedby')) === document.querySelector('#ees-work-panel .ew-overview-blocked'); })));
  const centres = await page.evaluate(() => [...document.querySelectorAll('#ees-work-panel .ew-overview-stage-row')].map(row => { const c = e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }; return Math.abs(c(row.querySelector('.ew-center-task-number')) - c(row.querySelector('strong'))); }));
  if (wide) check('SL6 on a one-line row the number and the name share a centre line', centres.every(d => d <= 1), centres.join(','));
  const warn = contrast(await css(P + '.ew-overview-blocked', 'color'), await css(P + '.ew-overview-blocked', 'backgroundColor'));
  check('SL6 the line reads at 4.5:1 or more', warn >= 4.5, warn.toFixed(2));
  await click(P + '[data-action=workspace_open]');
  check('SL6 워크스페이스에서 열기 says what it would open (the mock opens nothing)', /워크스페이스에서 이 절차의 편집 화면/.test(await note()), await note());
  await page.locator(P + '[data-action=overview_start]').click({ force: true }).catch(() => {}); await page.waitForTimeout(60);
  check('SL6 pressing the turned-off 시작 does nothing', (await state()).view === 'overview' && (await state()).runs.fw === null);
  await noOverflow('SL6'); await shot('SL6');
  await click(P + '.ew-operation-stage[data-node-id=s1]');
  s = await summary();
  check('SL6 inside a stage without jobs: the product\'s empty list, 시작 off there too, and the same line with its way out', (await text(P + '.ew-center-task-list .ew-empty')) === '등록된 작업이 없습니다.' && s.button === '시작' && s.disabled === true && (await text(P + '.ew-stage-runtime .ew-overview-blocked span')) === '작업 없는 단계 3개 · 워크스페이스에서 작업을 추가해 다시 게시해야 시작됩니다' && (await count(P + '.ew-stage-runtime [data-action=workspace_open]')) === 1, JSON.stringify(s));
  await shot('SL6-stage');

  // ---- SL7: a long procedure in the middle of a round ----
  await show('SL7'); s = await summary(); r = await rows();
  check('SL7 eight stages: 3 / 8 완료, the round is named on the place line', r.length === 8 && s.title === '단계 8개' && s.done === '3 / 8 완료' && (await text(P + '.ew-center-scope')) === '11월 회차 · 1공장 · EES', JSON.stringify(s));
  check('SL7 states read down one column: 완료 ×3, 2 / 5 완료, a mark, then 0 / N 완료', r.slice(0, 3).every(x => x.right === '완료') && r[3].right === '2 / 5 완료' && r[3].current && r[4].right === '실행 실패 1 0 / 3 완료' && r.slice(5).every(x => /^0 \/ \d 완료$/.test(x.right)), JSON.stringify(r.map(x => x.right)));
  check('SL7 every row is 56 to 58px', r.every(x => x.h >= 56 && x.h <= 58), r.map(x => x.h).join(','));
  const seen = await page.evaluate(() => { const c = document.querySelector('#ees-work-content').getBoundingClientRect(); return [...document.querySelectorAll('#ees-work-panel .ew-overview-stage-row')].filter(row => row.getBoundingClientRect().bottom <= c.bottom).length; });
  check('SL7 how many of the eight rows are whole above the fold (reported)', seen >= (height >= 768 ? 6 : 1), seen);
  if (wide) { const ends = await page.evaluate(() => [...document.querySelectorAll('#ees-work-panel .ew-overview-stage-state')].filter(e => e.children.length).map(e => Math.round(e.getBoundingClientRect().right))); check('SL7 the states end on one vertical line', new Set(ends).size === 1, ends.join(',')); }
  await noOverflow('SL7'); await shot('SL7');
  await click(P + '[data-action=overview_continue]');
  check('SL7 이어서 하기 opens the fourth stage, at its first job not settled', (await state()).stage === 'u4' && (await focused()) === '태그 목록 조회', await focused());
  // under 1440 the left menu is the product's folded rail, whose groups are closed
  if (width >= 1440) {
    await click('#ees-work-entry [data-workflow-id=fw]');
    check('the left menu opens the other procedure on its stage list', (await state()).proc === 'fw' && (await state()).view === 'overview' && (await text(P + '.ew-overview-head h2')) === '방화벽 확인');
    await click('#ees-work-entry [data-workflow-id=setup]');
    check('and back, with the round as it was left', (await state()).proc === 'setup' && (await summary()).done === '3 / 8 완료');
  }

  // ---- a key held down decides nothing ----
  await show('SL1'); await page.focus(P + '[data-action=overview_start]');
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(40); }
  st = await state();
  check('Enter pressed eight times from 시작 starts the round and opens the first stage, and decides or runs no job', st.view === 'stage' && st.stage === 's1' && Object.keys(st.runs.fw.jobs).length === 0, JSON.stringify(st.runs.fw));
  // ---- 다음 단계 goes on, never back ----
  await show('SL3'); await click(P + '.ew-operation-stage[data-node-id=s3]');
  await click(P + '[data-stage-job=e] .ew-vd-run'); await page.waitForTimeout(900); await click(P + '[data-stage-job=f] .ew-vd-confirm-main');
  s = await summary();
  check('the last stage done while an earlier one has work left: no 다음 단계 (the product\'s turned-off 지금 실행), and the stage to go on with is still the earlier one', s.action === 'execute_scope' && s.disabled === true && (await count(P + '[data-action=stage_next]')) === 0 && (await state()).current === 's2', JSON.stringify(s));
  await click(P + '.ew-run-back'); r = await rows();
  check('back on the list: the last stage 완료, the second still marked to go on with', r[2].right === '완료' && r[1].current && (await summary()).done === '2 / 3 완료');
  // ---- a job running shows on the stage row ----
  await click(P + '.ew-operation-stage[data-node-id=s2]'); await show('SL2');
  await click(P + '[data-stage-job=b] .ew-vd-run'); await click(P + '.ew-run-back'); r = await rows();
  check('a stage with a job running says 실행 중 on its row', r[0].right === '실행 중', r[0].right);
  await page.waitForTimeout(900); r = await rows();
  check('and the row follows when the run ends', r[0].right === '1 / 2 완료', r[0].right);
  // ---- the two screens share their measures ----
  await show('SL3'); const overviewRow = await box(P + '.ew-stage-summary'), overviewGap = (await box(P + '.ew-operation-stages')).y - (await box(P + '.ew-stage-summary .ew-stage-run-button')).b, overviewTop = await css(P + '#ees-work-content', 'paddingTop');
  await show('SL2'); const stageRow = await box(P + '.ew-stage-summary'), stageGap = (await box(P + '.ew-center-task-list')).y - (await box(P + '.ew-stage-summary .ew-stage-run-button')).b, stageTop = await css(P + '#ees-work-content', 'paddingTop');
  if (wide) check('the heading row is as tall on the stage list as on the stage screen, the action as far from the list, the page top the same', Math.abs(overviewRow.h - stageRow.h) <= 1 && Math.abs(overviewGap - stageGap) <= 1 && overviewTop === stageTop, `${overviewRow.h}/${stageRow.h} ${overviewGap}/${stageGap} ${overviewTop}/${stageTop}`);
  await show('SL3');
  check('name and the line under it are 2px apart, as in a job row', (await css(P + '.ew-overview-stage-text', 'rowGap')) === '2px' || !wide);
  if (width <= 420) check('on a narrow panel the job count and the state are parted by a dot', (await page.evaluate(() => getComputedStyle(document.querySelector('#ees-work-panel .ew-overview-stage-row small'), '::after').content)) === '"·"');

  // ---- what the mock does not cover is said, not silently ignored ----
  await show('SL2');
  for (const [sel, word] of [['[data-tab=log]', '실행 기록'], ['[data-action=stage_details]', '진행 건 상세'], ['[data-action=job]', '작업 화면'], ['[data-action=stage_evidence]', '판정 기록'], ['.ew-vd-confirm-more', '다른 판정']]) {
    await click(P + sel); check(`a press the mock does not cover says so: ${word}`, (await note() || '').includes(word), await note());
  }

  // ---- a long stage name wraps and nothing is pushed off ----
  await show('SL3');
  await page.evaluate(() => { document.querySelector('#ees-work-panel .ew-overview-stage-row:nth-child(2) strong').textContent = '서버에서 OA망으로 나가는 통신을 막는 방화벽 규칙이 있는지 대역별로 하나씩 확인하는 단계'; });
  const long = await page.evaluate(() => { const row = document.querySelector('#ees-work-panel .ew-overview-stage-row:nth-child(2)'), c = document.querySelector('#ees-work-content'), n = row.querySelector('.ew-center-task-number').getBoundingClientRect(), r = row.getBoundingClientRect(), state = row.querySelector('.ew-overview-stage-state').getBoundingClientRect(), icon = row.querySelector('.ew-icon').getBoundingClientRect(); return { over: c.scrollWidth - c.clientWidth, numberCentre: Math.round(n.top + n.height / 2 - r.top - row.clientTop), stateRight: Math.round(state.right), iconLeft: Math.round(icon.left), rowRight: Math.round(r.right) }; });
  check('a long stage name wraps inside the row; the number stays on the first line so the rail still meets it', long.over <= 0 && long.numberCentre === 28 && long.stateRight <= long.iconLeft && long.iconLeft < long.rowRight, JSON.stringify(long));
  await shot('SL3-long-name');

  check('no script error and no request left the page', errors.length === 0 && requests.length === 0, errors.concat(requests).join(' | '));
  await page.close();
}

// The stage screen of the mock is meant to be the product's. Draw the same data with the product's own code and compare.
async function compare(browser) {
  current = 'product';
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.goto('file://' + path.resolve(file));
  const norm = html => html.replace(/ src="[^"]*"/g, '').replace(/\s+/g, ' ').replace(/> </g, '><').replace(/=""/g, '').trim();
  const cut = html => html.replace(/<button type="button" class="ew-secondary ew-stage-run-button"[\s\S]*?<\/button>/, '');
  const mock = async (preset, stage) => { await page.evaluate(s => window.mockShow(s), preset); if ((await page.evaluate(() => window.mockState().view)) !== 'stage') await page.locator(`#ees-work-panel .ew-operation-stage[data-node-id=${stage}]`).click(); return page.evaluate(() => document.querySelector('#ees-work-content').innerHTML); };
  const product = await browser.newPage();
  await product.setContent('<!doctype html><html><body></body></html>');
  await product.addScriptTag({ content: fs.readFileSync(path.join(repo, 'branding/ees/ui/ees-work-view.js'), 'utf8') });
  const draw = (jobs, attempts, stage, live) => product.evaluate(([jobs, attempts, stage, live]) => {
    const tool = { mode: 'tool', human_confirmation: false, result_block: 'values', tool_reference: { tool_id: 'native', function: 'read', content_hash: 'x' } }, human = { mode: 'human', result_block: 'human_confirm' };
    const J = (id, parent, name, kind, line) => ({ id, type: 'j', parent, name, ...(kind === 'T' ? tool : human), instructions: line });
    const nodes = { p: { id: 'p', type: 'p', children: ['s1', 's2', 's3'] }, s1: { id: 's1', type: 't', parent: 'p', name: '서버 IP 확인', children: ['a', 'b'] }, s2: { id: 's2', type: 't', parent: 'p', name: 'OA망 IP 확인', children: ['c', 'd'] }, s3: { id: 's3', type: 't', parent: 'p', name: '서버 → OA망 ping 테스트', children: ['e', 'f'] },
      a: J('a', 's1', '대상 서버 확인', 'H', '이번에 확인할 서버를 정합니다.'), b: J('b', 's1', '서버 IP 조회', 'T', '자산 목록에서 서버 IP를 가져옵니다.'), c: J('c', 's2', 'OA망 IP 조회', 'T', 'OA망 대역을 가져옵니다.'), d: J('d', 's2', 'OA망 대역 확인', 'H', '조회한 IP가 OA망 대역인지 봅니다.'), e: J('e', 's3', 'ping 실행', 'T', '서버에서 OA망으로 ping을 보냅니다.'), f: J('f', 's3', '응답 확인', 'H', '응답이 왔는지 봅니다.') };
    const definition = { name: '방화벽 확인', nodes }, saved = {};
    for (const id of 'abcdef') { const v = jobs[id] || '', human = nodes[id].mode === 'human'; saved[id] = v === 'ok' ? { status: 'completed', can_decide: true, decisions: { job: { id: 'd' + id, item_id: 'job', verdict: 'completed', actor_id: 'me', created_at: '2026-11-30T00:00:00Z' } } } : v === 'done' ? { status: 'completed', attempt_id: 'at' + id, can_execute: true } : v === 'failed' ? { status: 'failed', attempt_id: 'at' + id, can_execute: true } : human ? { status: 'ready', can_decide: true } : { status: 'ready', can_execute: true }; }
    const base = { ok: true, capabilities: { actor_id: 'me' }, factories: [{ id: 'F1', name: '1공장' }], people: [], workflow: { id: 'w', name: '방화벽 확인', system_id: 'EES', published_version: 1, published: definition }, operations: {}, runs: [] };
    const run = { id: 'r', workflow_id: 'w', status: 'open', revision: 1, factory_id: 'F1', system_id: 'EES', definition, attempts: attempts.map(([id, status]) => ({ id: 'at' + id, job_id: id, number: 1, status, created_at: '2026-11-30T00:00:00Z', finished_at: '2026-11-30T00:00:01Z', result: {} })), jobs: saved };
    const sel = { mode: 'work', workflow_id: 'w', factory_id: 'F1', system_id: 'EES', tab: 'overview', stage_id: stage };
    const holder = document.createElement('div'); holder.innerHTML = workStageHTML(live ? { ...base, run } : base, live ? { ...sel, run_id: 'r' } : sel, nodes[stage]).body; return holder.innerHTML;
  }, [jobs, attempts, stage, live]);
  const cases = [
    ['before a round (SL1, first stage)', await mock('SL1', 's1'), await draw({}, [], 's1', false), false],
    ['a round just started (SL2)', await mock('SL2', 's1'), await draw({}, [], 's1', true), false],
    ['a failed tool job beside a job to decide (SL4, second stage)', await mock('SL4', 's2'), await draw({ a: 'ok', b: 'done', c: 'failed' }, [['b', 'succeeded'], ['c', 'failed']], 's2', true), false],
    ['a stage half done (SL3, second stage)', await mock('SL3', 's2'), await draw({ a: 'ok', b: 'done', c: 'done' }, [['b', 'succeeded'], ['c', 'succeeded']], 's2', true), false],
    ['every job settled: 끝내기 (SL5, last stage)', await mock('SL5', 's3'), await draw({ a: 'ok', b: 'done', c: 'done', d: 'ok', e: 'done', f: 'ok' }, [['b', 'succeeded'], ['c', 'succeeded'], ['e', 'succeeded']], 's3', true), false],
    // the one place the mock adds to the stage screen: its action when the stage is done. Everything else must match.
    ['a finished stage with work left elsewhere, apart from the action of the page (SL3, first stage)', await mock('SL3', 's1'), await draw({ a: 'ok', b: 'done', c: 'done' }, [['b', 'succeeded'], ['c', 'succeeded']], 's1', true), true]
  ];
  for (const [name, mine, theirs, apart] of cases) {
    const a = norm(apart ? cut(mine) : mine), b = norm(apart ? cut(theirs) : theirs);
    let at = 0; while (at < a.length && a[at] === b[at]) at++;
    check(`the stage screen is what the product code draws: ${name}`, a === b, a === b ? `${a.length} chars` : `differs at ${at}: mock …${a.slice(Math.max(0, at - 60), at + 80)}… product …${b.slice(Math.max(0, at - 60), at + 80)}…`);
  }
  const mineDone = await mock('SL3', 's1'), theirsDone = await draw({ a: 'ok', b: 'done', c: 'done' }, [['b', 'succeeded'], ['c', 'succeeded']], 's1', true);
  check('in that case the product offers a turned-off 지금 실행 and the mock offers 다음 단계', /data-action="execute_scope"[^>]*data-own-disabled="true"[^>]*>[\s\S]*?지금 실행/.test(theirsDone) && /data-action="stage_next"/.test(mineDone) && !/data-action="stage_next"/.test(theirsDone));
  await page.close(); await product.close();
}

(async () => {
  const browser = await chromium.launch();
  for (const [w, h] of [[1920, 1080], [1366, 768], [640, 900], [420, 800]]) await run(browser, w, h);
  if (repo) await compare(browser);
  await browser.close();
  const failed = results.filter(r => !r.ok);
  const report = { mock: path.basename(file), sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), sizes: ['1920x1080', '1366x768', '640x900', '420x800'], product_comparison: Boolean(repo), checks: results.length, passed: results.length - failed.length, failed: failed.length, results };
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 1) + '\n');
  console.log(`${report.passed}/${report.checks} passed`); for (const f of failed) console.log('FAIL', f.size, f.name, '|', f.detail);
  process.exit(failed.length ? 1 : 0);
})();
