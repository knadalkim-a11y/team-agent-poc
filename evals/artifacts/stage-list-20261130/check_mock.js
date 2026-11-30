// Browser check of design mock 24, revision 2 (a procedure on the work side as one screen: its stages, and under the
// open stage that stage's jobs): walks the flow from opening the procedure to finishing the round, at wide and narrow
// windows, and checks what shows. Revision 1's check is in commit 254b88d.
// usage: node check_mock.js MOCK.html REPORT.json [SHOTDIR]
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const [file, reportPath, shotDir] = process.argv.slice(2);
const results = []; let current = '';
const check = (name, ok, detail) => { results.push({ size: current, name, ok: !!ok, detail: detail === undefined ? '' : String(detail) }); };
const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const ACCENT = 'rgb(43, 95, 168)', P = '#ees-work-panel ';
const stageRow = id => `${P}[data-stage=${id}]>.ew-run-stage-row`, jobRow = id => `${P}[data-stage-job=${id}]>.ew-run-job-row`;

async function run(browser, width, height) {
  current = width + 'x' + height;
  // columns: the list is wider than 560px, so the three places stand side by side; under that they go under the name
  const wide = width >= 1000, columnsLaidOut = width > 600, page = await browser.newPage({ viewport: { width, height } });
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
  const focusClass = () => page.evaluate(() => document.activeElement ? document.activeElement.className : '');
  const note = () => text('#mock-note');
  const click = async sel => { await page.locator(sel).first().click(); await page.waitForTimeout(60); };
  // a press at the middle of a place whatever is (or is not) there: an empty cell cannot be clicked as an element
  const pressAt = async (sel, times = 1) => { const b = await box(sel); for (let i = 0; i < times; i++) await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2); await page.waitForTimeout(80); };
  const stages = () => page.evaluate(() => [...document.querySelectorAll('#ees-work-panel .ew-run-stage')].map(st => { const row = st.querySelector('.ew-run-stage-row'), n = row.querySelector('.ew-center-task-number'), s = row.querySelector('.ew-run-state'), d = s.querySelector('.ew-vd-dot'), a = row.querySelector('.ew-run-act'); return { id: st.dataset.stage, state: st.dataset.stageState, open: st.dataset.open === 'true', fixed: st.dataset.static === 'true', number: n.textContent, numberBg: getComputedStyle(n).backgroundColor, name: row.querySelector('strong').textContent, says: s.textContent.trim(), dot: d ? d.dataset.verdict : '', quiet: s.hasAttribute('data-quiet'), act: a.textContent.trim(), h: Math.round(row.getBoundingClientRect().height), jobs: st.querySelectorAll('.ew-run-job').length }; }));
  const jobs = () => page.evaluate(() => [...document.querySelectorAll('#ees-work-panel .ew-run-job')].map(j => { const row = j.querySelector('.ew-run-job-row'), s = row.querySelector('.ew-run-state'), d = s.querySelector('.ew-vd-dot'), a = row.querySelector('.ew-run-act'); return { id: j.dataset.stageJob, open: j.dataset.expanded === 'true', name: row.querySelector('strong').textContent, line: row.querySelector('small').textContent, says: s.textContent.trim(), dot: d ? d.dataset.verdict : '', act: a.textContent.trim(), buttons: a.querySelectorAll('button').length, h: Math.round(row.getBoundingClientRect().height) }; }));
  // the left edge of each of the three places at the right end, for every row on the screen
  const columns = () => page.evaluate(() => [...document.querySelectorAll('#ees-work-panel :is(.ew-run-stage-row,.ew-run-job-row)')].map(row => { const x = e => e ? Math.round(e.getBoundingClientRect().left) : null, b = row.querySelector('.ew-run-act>*'); return { state: x(row.querySelector('.ew-run-state')), act: x(row.querySelector('.ew-run-act')), fold: x(row.lastElementChild), button: b ? Math.round(b.getBoundingClientRect().width) : null }; }));
  const overflow = () => page.evaluate(() => { const c = document.querySelector('#ees-work-content'), d = document.documentElement; return { page: d.scrollWidth - d.clientWidth, panel: c.scrollWidth - c.clientWidth, cut: [...c.querySelectorAll('strong,small,h2,h3,p,span,button')].filter(e => e.scrollWidth - e.clientWidth > 1 && getComputedStyle(e).overflow !== 'visible').length }; });
  const noOverflow = async where => { const o = await overflow(); check(`${where}: nothing runs off sideways or is cut`, o.page <= 0 && o.panel <= 0 && o.cut === 0, JSON.stringify(o)); };
  const shot = async name => { if (shotDir) { await page.mouse.move(2, 2); await page.waitForTimeout(250); await page.screenshot({ path: path.join(shotDir, `${name}-${width}.png`) }); } };
  const summary = () => page.evaluate(() => { const s = document.querySelector('#ees-work-panel .ew-stage-summary'), b = s.querySelector('.ew-stage-run-button'); return { title: s.querySelector('h3').textContent, done: (s.querySelector('.ew-stage-completed') || { textContent: '' }).textContent, button: b ? b.textContent.trim() : '', disabled: b ? b.disabled : null, action: b ? b.dataset.action : '' }; });
  const aligned = async where => { const c = await columns(), one = key => new Set(c.map(x => x[key])).size === 1, widths = [...new Set(c.map(x => x.button).filter(Boolean))]; if (columnsLaidOut) check(`${where}: every row, stage or job, has its state, its button and its fold on the same three vertical lines; buttons are one width`, one('state') && one('act') && one('fold') && widths.length <= 1, JSON.stringify({ state: [...new Set(c.map(x => x.state))], act: [...new Set(c.map(x => x.act))], fold: [...new Set(c.map(x => x.fold))], widths })); };

  // ---- the strip above the screen ----
  check('the mock opens on the first screen, marked as a mock that neither saves nor runs', (await text('#mock-badge')) === '시안 2 · 저장·실행 안 됨 · SL1', await text('#mock-badge'));
  check('seven screens can be picked from the strip', (await count('#mock-guide [data-step]')) === 7);
  const startsFolded = height < 900 || !wide, folded = await page.evaluate(() => document.querySelector('#mock-guide').dataset.collapsed === 'true');
  check('on a short or narrow window the explanation starts folded, on a tall wide one it is open', folded === startsFolded, folded);
  check('folding hides the explanation only: the screen buttons stay within the window', (await page.evaluate(() => [...document.querySelectorAll('#mock-guide [data-step]')].every(b => b.getBoundingClientRect().width > 1 && b.getBoundingClientRect().right <= innerWidth + 1))));
  await click('#mock-fold'); check('the fold button toggles the explanation', (await page.evaluate(() => document.querySelector('#mock-guide').dataset.collapsed === 'true')) !== folded); await click('#mock-fold');
  check('a narrow window shows the work panel alone; a wide one keeps the left menu', (await page.evaluate(() => getComputedStyle(document.querySelector('.fu-side')).display !== 'none')) === wide);
  check('one version only: nothing to compare or switch in the strip', (await count('#mock-guide button:not([data-step]):not(#mock-fold)')) === 0);

  // ---- SL1: the procedure before a round ----
  await show('SL1');
  check('SL1 head: the procedure name at the title step (24px bold), its purpose and its place under it, no path above it', (await text(P + '.ew-vd-title h2')) === '방화벽 확인' && (await css(P + '.ew-vd-title h2', 'fontSize')) === '24px' && (await css(P + '.ew-vd-title h2', 'fontWeight')) === '700' && (await text(P + '.ew-overview-purpose')) === '서버에서 OA망으로 통신이 되는지 확인합니다.' && (await text(P + '.ew-center-scope')) === '1공장 · EES' && (await count(P + '.ew-center-breadcrumb')) === 0);
  check('SL1 the three tabs stand under the head, for the whole procedure', (await text(P + '.ew-center-tabs')).replace(/\s/g, '') === '업무내용실행기록판정기준' && (await page.evaluate(() => document.querySelector('#ees-work-panel .ew-center-tabs [data-tab=work]').getAttribute('aria-pressed'))) === 'true');
  let s = await summary();
  check('SL1 heading row: 단계 3개 (16px), no progress before a round, 시작 on', s.title === '단계 3개' && s.done === '' && s.button === '시작' && s.disabled === false && (await css(P + '.ew-stage-summary h3', 'fontSize')) === '16px', JSON.stringify(s));
  let list = await box(P + '.ew-run-tree'), button = await box(P + '.ew-stage-summary .ew-stage-run-button');
  check('SL1 시작 stands at the right end of the heading row, in line with the list edge', Math.abs(button.r - list.r) <= 1 && button.b <= list.y, `${button.r} / ${list.r}`);
  check('SL1 the list is one surface (1px line, 12px corner, a light shadow)', (await css(P + '.ew-run-tree', 'borderTopWidth')) === '1px' && (await css(P + '.ew-run-tree', 'borderTopLeftRadius')) === '12px' && (await css(P + '.ew-run-tree', 'boxShadow')) !== 'none');
  let st = await stages();
  check('SL1 three stages in order, none open, each saying how many jobs it has', st.length === 3 && st.map(x => x.number).join('') === '123' && st.every(x => !x.open && x.says === '작업 2개' && x.quiet && x.jobs === 0 && x.numberBg !== ACCENT), JSON.stringify(st.map(x => [x.name, x.says])));
  check('SL1 a stage is set apart by its level: number 28px, name 16px bold', (await box(stageRow('s1') + ' .ew-center-task-number')).w === 28 && (await css(stageRow('s1') + ' strong', 'fontSize')) === '16px' && (await css(stageRow('s1') + ' strong', 'fontWeight')) === '700');
  if (columnsLaidOut) check('SL1 a closed stage is one line, 56 to 58px', st.every(x => x.h >= 56 && x.h <= 58), st.map(x => x.h).join(','));
  check('SL1 the stage numbers are joined by the rail', (await page.evaluate(() => getComputedStyle(document.querySelector('#ees-work-panel .ew-run-stage'), '::before').width)) === '1px');
  check('SL1 the left menu marks this procedure', width < 1440 || (await text('#ees-work-entry [aria-current=page]')) === '방화벽 확인');
  await noOverflow('SL1'); await shot('SL1');

  // a stage opens in place; before a round its jobs can be read, not run
  await click(stageRow('s2') + ' .ew-run-stage-toggle'); st = await stages(); let jb = await jobs();
  check('pressing a stage shows its jobs under it, indented, in the same list (no second screen, no box inside the list)', st[1].open && st[1].jobs === 2 && (await state()).open.join() === 's2' && (await box(jobRow('c') + ' strong')).x > (await box(stageRow('s2') + ' strong')).x && (await count(P + '.ew-run-tree .ew-center-task-list')) === 0 && (await css(P + '.ew-run-jobs', 'borderTopWidth')) === '0px');
  check('a job is set a level below: number 22px, name 14px semi-bold, a line under it saying who settles it', (await box(jobRow('c') + ' .ew-center-task-number')).w === 22 && (await css(jobRow('c') + ' strong', 'fontSize')) === '14px' && (await css(jobRow('c') + ' strong', 'fontWeight')) === '600' && jb[0].line === '자동 판정 · OA망 대역을 가져옵니다.' && jb[1].line === '직접 판정 · 조회한 IP가 OA망 대역인지 봅니다.', JSON.stringify(jb.map(x => x.line)));
  check('before a round the jobs say where they stand and have no button: 시작 is the one way to begin', jb[0].says === '실행 필요' && jb[1].says === '확인 필요' && jb.every(x => x.act === '') && (await count(P + '.ew-run-tree button:not([data-action$=toggle])')) === 0, JSON.stringify(jb.map(x => [x.says, x.act])));
  check('the opened stage\'s toggle says so to a screen reader', (await page.evaluate(() => { const b = document.querySelector('#ees-work-panel [data-stage=s2] .ew-run-stage-toggle'); return b.getAttribute('aria-expanded') === 'true' && Boolean(document.getElementById(b.getAttribute('aria-controls'))); })));
  await page.evaluate(() => document.querySelector('#ees-work-panel [data-stage=s3]').scrollIntoView({ block: 'center' }));
  const held = (await box(stageRow('s3'))).y;
  await click(stageRow('s3') + ' .ew-run-state'); st = await stages();
  check('pressing anywhere on another stage\'s row (outside the button place) opens it too; the stage already open stays, and the pressed row does not move', st[2].open && st[1].open && Math.abs((await box(stageRow('s3'))).y - held) <= 1, JSON.stringify(st.map(x => x.open)));
  await click(stageRow('s3') + ' .ew-run-stage-toggle'); await click(stageRow('s2') + ' .ew-run-fold'); st = await stages();
  check('pressing an open stage again, on its name or on its fold, folds it', st.every(x => !x.open));
  await pressAt(stageRow('s2') + ' .ew-run-act'); st = await stages();
  check('a press in the place of the button, where there is no button, does nothing', st.every(x => !x.open));
  check('an unfolded stage carries no accent (the product\'s rule: the accent is for where one is)', (await page.evaluate(() => { document.querySelector('#ees-work-panel [data-stage=s1] .ew-run-stage-toggle').click(); return getComputedStyle(document.querySelector('#ees-work-panel [data-stage=s1] .ew-center-task-number')).backgroundColor; })) !== ACCENT);
  await click(stageRow('s1') + ' .ew-run-stage-toggle');
  await page.focus(stageRow('s1') + ' .ew-run-stage-toggle'); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
  check('a stage row shows a focus line inside the row', (await css(stageRow('s1') + ' .ew-run-stage-toggle', 'outlineStyle')) === 'solid' && (await css(stageRow('s1') + ' .ew-run-stage-toggle', 'outlineOffset')) === '-2px');

  // ---- the flow: 시작 opens the first stage ----
  await click(P + '[data-action=overview_start]');
  let now = await state(); st = await stages(); jb = await jobs(); s = await summary();
  check('시작 starts the round and opens the first stage in place (SL2)', now.runs.fw !== null && now.open.join() === 's1' && st[0].open && (await badge()) === 'SL2', JSON.stringify([now.open, await badge()]));
  check('SL2 the heading row now counts 0 / 3 완료 and has no dark button until the end', s.done === '0 / 3 완료' && s.button === '', JSON.stringify(s));
  check('SL2 focus is at the first job, on its name (not on a button that decides)', (await focusClass()) === 'ew-run-job-toggle' && (await focused()).startsWith('1대상 서버 확인'), await focused());
  check('SL2 only rows with something to do have a button: 적합 on the person\'s job, 실행 on the tool job; a stage with one tool job needs no button of its own', jb[0].act === '적합' && jb[0].buttons === 2 && jb[1].act === '실행' && st.every(x => x.act === ''), JSON.stringify([jb.map(x => x.act), st.map(x => x.act)]));
  check('SL2 states: the open stage 0 / 2 완료, its jobs 확인 필요 and 실행 필요 in the quiet colour', st[0].says === '0 / 2 완료' && jb[0].says === '확인 필요' && jb[1].says === '실행 필요' && st[1].says === '0 / 2 완료' && st[1].quiet, JSON.stringify(st.map(x => x.says)));
  await aligned('SL2'); await noOverflow('SL2'); await shot('SL2');
  await click(jobRow('a') + ' .ew-vd-confirm-main'); jb = await jobs();
  check('적합 settles the job: a green dot and 적합, the button gone, focus still on that job', jb[0].says === '적합' && jb[0].dot === 'ok' && jb[0].act === '' && (await focused()).startsWith('1대상 서버 확인') && (await stages())[0].says === '1 / 2 완료', JSON.stringify(jb[0]) + ' ' + await focused());
  // a job opened under its row: what used to be on the row
  await click(jobRow('a') + ' .ew-run-job-toggle');
  check('pressing a job\'s name opens it under its row: its record, 판정 바꾸기 and 자세히; the opened job carries the accent', (await jobs())[0].open && /^적합 · EES 공용 계정 · \d{4}\. \d{2}\. \d{2}\. \d{2}:\d{2}$/.test(await text(P + '#job-under-a p')) && (await text(P + '#job-under-a')).includes('판정 바꾸기') && (await text(P + '#job-under-a')).includes('자세히') && (await css(jobRow('a'), 'backgroundColor')) === 'rgb(237, 242, 250)' && (await css(jobRow('a') + ' .ew-center-task-number', 'backgroundColor')) === ACCENT, await text(P + '#job-under-a'));
  await shot('SL2-job-open');
  await click(P + '#job-under-a [data-action=job_verdict]'); check('판정 바꾸기 says what it would open', (await note() || '').includes('다른 판정'), await note());
  await click(P + '#job-under-a [data-action=job_detail]'); check('자세히 says what it would open', (await note() || '').includes('작업 화면'), await note());
  await click(jobRow('a') + ' .ew-run-fold'); check('pressing the fold closes it again', !(await jobs())[0].open);
  await click(jobRow('b') + ' .ew-vd-run'); jb = await jobs(); st = await stages();
  check('실행 shows 실행 중 on the job and on its stage, and cannot be pressed twice', jb[1].says === '실행 중' && jb[1].act === '실행 중' && st[0].says === '실행 중' && (await page.evaluate(() => document.querySelector('#ees-work-panel [data-stage-job=b] .ew-vd-run').disabled)), JSON.stringify([jb[1], st[0].says]));
  const rowAt = (await box(jobRow('b'))).y;
  await page.waitForTimeout(900); st = await stages(); jb = await jobs(); now = await state();
  check('when the stage is done nothing folds, opens or moves by itself: it stays open, says 완료, and offers 다음 단계 where its button goes (SL3)', st[0].open && st[0].says === '완료' && st[0].dot === 'ok' && st[0].act === '다음 단계' && !st[1].open && now.open.join() === 's1' && Math.abs((await box(jobRow('b'))).y - rowAt) <= 1 && (await summary()).done === '1 / 3 완료' && (await badge()) === 'SL3', JSON.stringify(st.map(x => [x.open, x.says, x.act])));
  check('the job that ran has no button left; the focus is on that job, not on 다음 단계', jb[1].act === '' && (await focusClass()) === 'ew-run-job-toggle' && (await focused()).startsWith('2서버 IP 조회'), await focused());
  await shot('SL2-stage-done');
  // a second press where the button was must not run anything
  await pressAt(jobRow('b') + ' .ew-run-act', 2); now = await state();
  check('pressing twice more where 실행 was does nothing', Object.keys(now.runs.fw.jobs).length === 2 && now.open.join() === 's1' && !(await jobs())[1].open, JSON.stringify(now.runs.fw.jobs));
  await page.evaluate(() => document.querySelector('#ees-work-panel [data-stage=s1]>.ew-run-stage-row').scrollIntoView({ block: 'center' }));
  const stageAt = (await box(stageRow('s1'))).y;
  await page.locator(stageRow('s1') + ' [data-action=stage_next]').dblclick(); await page.waitForTimeout(80); st = await stages(); now = await state();
  check('다음 단계, even pressed twice, folds this stage and opens the next under it, and runs nothing; the row that was pressed has not moved', !st[0].open && st[1].open && now.open.join() === 's2' && Object.keys(now.runs.fw.jobs).length === 2 && Math.abs((await box(stageRow('s1'))).y - stageAt) <= 1 && st[0].act === '', JSON.stringify([st.map(x => x.open), now.runs.fw.jobs]));
  await aligned('SL3'); await noOverflow('SL3');
  await page.waitForTimeout(520); await click(jobRow('c') + ' .ew-vd-run'); await page.waitForTimeout(900);
  await click(jobRow('c') + ' .ew-run-job-toggle');
  check('a tool job that ran: its record and 다시 실행 are under the row, not on it', (await jobs())[0].act === '' && /^1차 실행 · .* · 실행 완료$/.test(await text(P + '#job-under-c p')) && (await text(P + '#job-under-c [data-action=job_run]')) === '다시 실행', await text(P + '#job-under-c'));
  await page.waitForTimeout(520); await page.locator(jobRow('d') + ' .ew-vd-confirm-main').dblclick(); await page.waitForTimeout(80); now = await state();
  check('적합 pressed twice settles that one job and nothing in the next stage', now.runs.fw.jobs.d === 'ok' && !('e' in now.runs.fw.jobs) && !('f' in now.runs.fw.jobs) && now.open.join() === 's2', JSON.stringify(now.runs.fw.jobs));
  await page.waitForTimeout(520); await click(stageRow('s2') + ' [data-action=stage_next]');
  check('다음 단계 opens the last stage in turn; the focus is on that stage\'s row, not on a button that decides or runs', (await state()).open.join() === 's3' && (await stages())[2].open && (await focusClass()) === 'ew-run-stage-toggle' && (await focused()).startsWith('3서버'), await focused());
  await page.waitForTimeout(520);
  await click(jobRow('e') + ' .ew-vd-run'); await page.waitForTimeout(900); await click(jobRow('f') + ' .ew-vd-confirm-main');
  st = await stages(); s = await summary();
  check('when every job is settled every stage says 완료, no stage offers 다음 단계, and the heading row offers 끝내기 (SL5)', st.every(x => x.says === '완료' && x.act === '') && s.done === '3 / 3 완료' && s.button === '끝내기' && (await badge()) === 'SL5', JSON.stringify(s));
  check('the focus is on the job just settled, not on 끝내기', (await focusClass()) === 'ew-run-job-toggle', await focused());
  await noOverflow('SL5');
  await click(P + '[data-action=finish_run]'); s = await summary(); st = await stages();
  check('끝내기 ends the round: 시작 again, the stages folded and saying their job counts, the last round said under the title', (await badge()) === 'SL1' && s.button === '시작' && s.done === '' && st.every(x => x.says === '작업 2개' && !x.open) && /^지난 회차 · \d{4}\. \d{2}\. \d{2}\. \d{2}:\d{2} 끝남$/.test(await text(P + '.ew-last-run')), await text(P + '.ew-last-run'));
  check('after 끝내기 the focus is on the panel, not on 시작', (await focused()) === '업무 패널', await focused());
  await page.keyboard.press('Enter'); await page.waitForTimeout(60);
  check('Enter after 끝내기 does not start a round', (await state()).runs.fw === null);
  await shot('SL1-after-finish');

  // ---- a key held down decides nothing ----
  await show('SL1'); await page.focus(P + '[data-action=overview_start]');
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(40); }
  now = await state();
  check('Enter pressed eight times from 시작 starts the round and opens the first stage, and decides or runs no job', now.open.join() === 's1' && Object.keys(now.runs.fw.jobs).length === 0, JSON.stringify(now.runs.fw.jobs));

  // ---- SL3 and SL5 from the strip: coming back in the middle, and at the end ----
  await show('SL3'); st = await stages(); jb = await jobs();
  check('SL3 opens with the stage to go on with unfolded (1 / 2 완료) and the finished stage folded to 완료', st[0].says === '완료' && !st[0].open && st[1].open && st[1].says === '1 / 2 완료' && st[2].says === '0 / 2 완료' && st[2].quiet && jb.length === 2, JSON.stringify(st.map(x => [x.open, x.says])));
  check('SL3 the job that is done has no button; the job to do has 적합', jb[0].says === '실행 완료' && jb[0].act === '' && jb[1].says === '확인 필요' && jb[1].act === '적합', JSON.stringify(jb.map(x => [x.says, x.act])));
  check('SL3 the title is in view when the screen opens', (await box(P + '.ew-vd-title h2')).y >= (await box(P + '#ees-work-content')).y);
  await aligned('SL3 from the strip'); await shot('SL3');
  // out of order: a later stage first
  await click(stageRow('s3') + ' .ew-run-stage-toggle'); await click(jobRow('e') + ' .ew-vd-run'); await page.waitForTimeout(900); await click(jobRow('f') + ' .ew-vd-confirm-main');
  st = await stages();
  check('a later stage done first: it says 완료 and offers no 다음 단계 (none follows); the earlier stage is still open with its job to do', st[2].says === '완료' && st[2].act === '' && st[1].open && (await summary()).done === '2 / 3 완료', JSON.stringify(st.map(x => [x.open, x.says, x.act])));
  await show('SL5'); st = await stages(); s = await summary();
  check('SL5 from the strip: every stage folded to 완료, 3 / 3 완료, 끝내기 the one dark button', st.every(x => !x.open && x.says === '완료') && s.done === '3 / 3 완료' && s.button === '끝내기' && (await count(P + '.ew-stage-run-button')) === 1, JSON.stringify(s));
  await shot('SL5');

  // ---- SL4: a failed job ----
  await show('SL4'); st = await stages(); jb = await jobs();
  check('SL4 the failed job: a red dot, 실행 실패, and 다시 실행 on the row; its stage says 실행 실패 1 with the same dot', jb[0].says === '실행 실패' && jb[0].dot === 'bad' && jb[0].act === '다시 실행' && st[1].says === '실행 실패 1' && st[1].dot === 'bad' && st[1].open, JSON.stringify([jb[0], st[1].says]));
  check('SL4 the dot is the product\'s danger colour', (await css(jobRow('c') + ' .ew-vd-dot', 'backgroundColor')) === 'rgb(191, 58, 43)');
  await click(jobRow('c') + ' .ew-run-job-toggle');
  check('SL4 opened, the failed job says why', /^1차 실행 · .* · 실행 실패 · 대상에서 응답이 없습니다$/.test(await text(P + '#job-under-c p')), await text(P + '#job-under-c p'));
  await click(jobRow('c') + ' .ew-run-job-toggle');
  await aligned('SL4'); await noOverflow('SL4'); await shot('SL4');
  await click(stageRow('s2') + ' .ew-run-stage-toggle'); st = await stages();
  check('SL4 folded, the stage still says 실행 실패 1', !st[1].open && st[1].says === '실행 실패 1');
  await click(stageRow('s2') + ' .ew-run-stage-toggle'); await click(jobRow('c') + ' .ew-vd-run'); await page.waitForTimeout(900);
  st = await stages(); jb = await jobs();
  check('after 다시 실행 the job is 실행 완료 and the stage counts 1 / 2 완료', jb[0].says === '실행 완료' && jb[0].act === '' && st[1].says === '1 / 2 완료', JSON.stringify([jb[0], st[1].says]));

  // ---- SL6: stages without jobs (the case the user saw) ----
  await show('SL6'); s = await summary(); st = await stages();
  check('SL6 시작 is off, says why (title) and points at the line (aria-describedby)', s.button === '시작' && s.disabled === true && (await page.evaluate(() => { const b = document.querySelector('#ees-work-panel [data-action=overview_start]'); return b.title === '작업이 없는 단계가 있어 시작할 수 없습니다' && document.getElementById(b.getAttribute('aria-describedby')) === document.querySelector('#ees-work-panel .ew-run-blocked'); })), JSON.stringify(s));
  check('SL6 the product\'s warning line stands above the heading row with the way to mend it', (await text(P + '.ew-run-blocked span')) === '작업 없는 단계 3개 · 워크스페이스에서 작업을 추가해 다시 게시해야 시작됩니다' && (await text(P + '.ew-run-blocked button')) === '워크스페이스에서 열기' && (await css(P + '.ew-run-blocked', 'backgroundColor')) === 'rgb(255, 248, 236)' && (await box(P + '.ew-run-blocked')).b <= (await box(P + '.ew-stage-summary')).y);
  const warn = contrast(await css(P + '.ew-run-blocked', 'color'), await css(P + '.ew-run-blocked', 'backgroundColor'));
  check('SL6 the line reads at 4.5:1 or more', warn >= 4.5, warn.toFixed(2));
  check('SL6 each stage says 작업 없음 with a dot and has nothing to unfold', st.length === 3 && st.every(x => x.state === 'empty' && x.says === '작업 없음' && x.dot === 'cond' && x.fixed) && (await count(P + '.ew-run-stage-toggle[data-action]')) === 0 && (await count(P + '.ew-run-fold')) === 0, JSON.stringify(st.map(x => x.says)));
  await click(stageRow('s1')); check('SL6 pressing such a row does nothing', (await state()).open.length === 0 && (await stages()).every(x => !x.open));
  await click(P + '[data-action=workspace_open]'); check('SL6 워크스페이스에서 열기 says what it would open', /워크스페이스에서 이 절차의 편집 화면/.test(await note()), await note());
  await page.locator(P + '[data-action=overview_start]').click({ force: true }).catch(() => {}); await page.waitForTimeout(60);
  check('SL6 pressing the turned-off 시작 does nothing', (await state()).runs.fw === null);
  await noOverflow('SL6'); await shot('SL6');

  // ---- SL7: a long procedure in the middle of a round ----
  await show('SL7'); s = await summary(); st = await stages(); jb = await jobs();
  check('SL7 eight stages: 3 / 8 완료, the round named on the place line, the fourth stage open with its five jobs', st.length === 8 && s.title === '단계 8개' && s.done === '3 / 8 완료' && (await text(P + '.ew-center-scope')) === '11월 회차 · 1공장 · EES' && st[3].open && jb.length === 5 && st.filter(x => x.open).length === 1, JSON.stringify(s));
  check('SL7 the states read down one column: 완료 ×3, 2 / 5 완료, 실행 실패 1, then 0 / N 완료', st.slice(0, 3).every(x => x.says === '완료' && x.dot === 'ok') && st[3].says === '2 / 5 완료' && st[4].says === '실행 실패 1' && st[4].dot === 'bad' && st.slice(5).every(x => /^0 \/ \d 완료$/.test(x.says) && x.quiet), JSON.stringify(st.map(x => x.says)));
  check('SL7 in the open stage: done jobs have no button, jobs to do have one each, and with two tool jobs still to run the stage has 지금 실행', jb.map(x => x.act).join('|') === '||실행|적합|실행' && st[3].act === '지금 실행' && st.filter(x => x.act).length === 1, jb.map(x => x.act).join('|'));
  if (columnsLaidOut) check('SL7 closed stages are 56 to 58px, job rows 56 to 58px', st.filter(x => !x.open).every(x => x.h >= 56 && x.h <= 58) && jb.every(x => x.h >= 56 && x.h <= 58), st.map(x => x.h).join(',') + ' / ' + jb.map(x => x.h).join(','));
  const view = await page.evaluate(() => { const c = document.querySelector('#ees-work-content').getBoundingClientRect(), h = document.querySelector('#ees-work-panel .ew-vd-title h2').getBoundingClientRect(), o = document.querySelector('#ees-work-panel [data-stage=u4]>.ew-run-stage-row').getBoundingClientRect(); return { title: h.top >= c.top, openRow: o.top >= c.top && o.bottom <= c.bottom, rows: [...document.querySelectorAll('#ees-work-panel .ew-run-stage-row')].filter(r => r.getBoundingClientRect().top >= c.top - 1 && r.getBoundingClientRect().bottom <= c.bottom + 1).length }; });
  check('SL7 opens at its top: the title is in view, and on a desktop window so is the open stage\'s row (how many stage rows show is reported)', view.title && (!wide || view.openRow), JSON.stringify(view));
  await aligned('SL7'); await noOverflow('SL7'); await shot('SL7');
  await click(stageRow('u4') + ' [data-action=stage_run]'); await page.waitForTimeout(1700); jb = await jobs(); st = await stages();
  check('지금 실행 runs the stage\'s tool jobs one after the other and goes when none is left', jb[2].says === '실행 완료' && jb[4].says === '실행 완료' && st[3].act === '' && st[3].says === '4 / 5 완료', JSON.stringify([jb.map(x => x.says), st[3]]));
  await page.evaluate(() => document.querySelector('#ees-work-panel [data-stage=u6]').scrollIntoView({ block: 'center' }));
  const sixAt = (await box(stageRow('u6'))).y;
  await page.locator(stageRow('u6') + ' .ew-run-stage-toggle').dblclick(); await page.waitForTimeout(80);
  check('a later stage pressed twice opens and folds again; its row does not move and nothing runs', Math.abs((await box(stageRow('u6'))).y - sixAt) <= 1 && !(await stages())[5].open && !('u6b' in (await state()).runs.setup.jobs));
  await click(stageRow('u5') + ' .ew-run-stage-toggle'); st = await stages(); jb = await jobs();
  check('opening the stage with the failure leaves the fourth open and shows 다시 실행 on the failed job', st[4].open && st[3].open && jb.length === 8 && jb[5].says === '실행 실패' && jb[5].act === '다시 실행', JSON.stringify(jb.map(x => [x.says, x.act])));
  await aligned('SL7 with two stages open'); await shot('SL7-two-open');
  if (width >= 1440) {
    await click('#ees-work-entry [data-workflow-id=fw]');
    check('the left menu opens the other procedure', (await state()).proc === 'fw' && (await text(P + '.ew-vd-title h2')) === '방화벽 확인');
    await click('#ees-work-entry [data-workflow-id=setup]');
    check('and back, with the round as it was left and the stage to go on with open', (await state()).proc === 'setup' && (await summary()).done === '3 / 8 완료' && (await state()).open.join() === 'u4');
    await show('SL2'); await click(jobRow('b') + ' .ew-vd-run'); await click('#ees-work-entry [data-workflow-id=setup]'); await page.waitForTimeout(900); await click('#ees-work-entry [data-workflow-id=fw]');
    check('a run that ends while another procedure is shown is not left as 실행 중', (await state()).runs.fw.jobs.b === 'done', JSON.stringify((await state()).runs.fw.jobs));
  }

  // ---- what the mock does not cover is said, not silently ignored ----
  await show('SL2');
  for (const [sel, word] of [['[data-tab=log]', '실행 기록'], ['[data-action=run_details]', '진행 건 상세'], ['.ew-vd-confirm-more', '다른 판정']]) { await click(P + sel); check(`a press the mock does not cover says so: ${word}`, (await note() || '').includes(word), await note()); }

  // ---- a long stage name wraps and nothing is pushed off ----
  await show('SL3');
  await page.evaluate(() => { document.querySelector('#ees-work-panel [data-stage=s2] .ew-run-stage-toggle strong').textContent = '서버에서 OA망으로 나가는 통신을 막는 방화벽 규칙이 있는지 대역별로 하나씩 확인하는 단계'; document.querySelector('#ees-work-panel [data-stage-job=d] strong').textContent = '조회한 OA망 IP가 허용 대역 목록에 들어 있는지 한 줄씩 대조해서 확인하는 작업'; });
  const long = await page.evaluate(() => { const st = document.querySelector('#ees-work-panel [data-stage=s2]'), c = document.querySelector('#ees-work-content'), n = st.querySelector('.ew-center-task-number').getBoundingClientRect(), r = st.getBoundingClientRect(); return { over: c.scrollWidth - c.clientWidth, numberCentre: Math.round(n.top + n.height / 2 - r.top - st.clientTop), overlap: [...st.querySelectorAll('.ew-run-stage-row,.ew-run-job-row')].some(row => { const a = row.firstElementChild.getBoundingClientRect(), b = row.querySelector('.ew-run-state').getBoundingClientRect(); return b.top < a.bottom && b.left < a.right - 1 && b.bottom > a.top; }) }; });
  check('long names wrap inside their rows; the stage number stays on the first line so the rail still meets it; nothing overlaps', long.over <= 0 && long.numberCentre === 28 && (!columnsLaidOut || !long.overlap), JSON.stringify(long));
  await page.evaluate(() => { document.querySelector('#ees-work-panel [data-stage-job=d] .ew-vd-confirm-main').textContent = '조건부 승인으로 처리'; });
  check('a long verdict word stays on one line in its button', (await box(jobRow('d') + ' .ew-vd-confirm-main')).h <= 34, (await box(jobRow('d') + ' .ew-vd-confirm-main')).h);
  await shot('SL3-long-names');

  // ---- a narrow panel ----
  if (!columnsLaidOut) {
    await show('SL4'); const c = await columns(), heights = (await stages()).map(x => x.h), acts = [...new Set(c.map(x => x.act).filter((x, i) => c[i].button))];
    check('on a narrow panel the state and the button go under the name; the buttons are one width and start on one vertical line', (await box(stageRow('s1') + ' .ew-run-state')).y > (await box(stageRow('s1') + ' strong')).y + 10 && [...new Set(c.map(x => x.button).filter(Boolean))].length <= 1 && acts.length === 1, JSON.stringify({ heights, acts }));
    check('on a narrow panel a button does not cover the line above it', (await box(jobRow('c') + ' .ew-run-act>*')).y >= (await box(jobRow('c') + ' small')).b - 1);
    check('on a narrow panel the dot-and-word state of a job starts at its name\'s edge', Math.abs((await box(jobRow('d') + ' .ew-run-state')).x - (await box(jobRow('d') + ' strong')).x) <= 1);
  }
  check('no script error and no request left the page', errors.length === 0 && requests.length === 0, errors.concat(requests).join(' | '));
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  for (const [w, h] of [[1920, 1080], [1440, 900], [1366, 768], [640, 900], [420, 800], [360, 740]]) await run(browser, w, h);
  await browser.close();
  const failed = results.filter(r => !r.ok);
  const report = { mock: path.basename(file), revision: 2, sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), sizes: ['1920x1080', '1440x900', '1366x768', '640x900', '420x800', '360x740'], checks: results.length, passed: results.length - failed.length, failed: failed.length, results };
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 1) + '\n');
  console.log(`${report.passed}/${report.checks} passed`); for (const f of failed) console.log('FAIL', f.size, f.name, '|', f.detail);
  process.exit(failed.length ? 1 : 0);
})();
