// Checks design mock 24 revision 4 in a browser: the same thing to do is in the same place on every row (revision 3)
// and every button of the two places is one shape, with only the fill saying what is to do now (revision 4).
// Every row keeps the places of revision 2 (where it stands, the fold) and two places for what can be done: what the
// tool does (run) and what the person does (person). The way on with the procedure (시작, 이어서 하기, 끝내기) is the one
// dark button above the list, which stays in sight. The check presses only what is drawn, from the first screen to
// 끝내기 on two procedures (one with every kind of job), and after every press reads every row again.
// A button's data-quiet marks what is done and still possible (다시 실행 after a good run, 판정 바꾸기 after a good
// answer): in revision 4 that is the plain frame, and everything else that can be pressed is filled with the accent.
// usage: node check_mock.js MOCK.html REPORT.json [SHOTDIR]
const {chromium}=require('playwright'),path=require('path'),fs=require('fs');
const [,, file, reportFile, shots]=process.argv;
const SIZES=[[1920,1080],[1440,900],[1366,768],[1280,720],[640,900],[420,800],[360,740]];
const SCREENS=['SL1','SL2','SL3','SL4','SL5','SL6','SL7','SL8','SL9'];
const RUN=['job_run','stage_run'],PERSON=['job_decide','job_verdict','job_list','job_open'];
const results=[];let failures=0;
const check=(where,what,ok,detail='')=>{results.push({where,what,ok:Boolean(ok),...(ok?{}:{detail:String(detail).slice(0,300)})});if(!ok){failures++;console.log('FAIL',where,'|',what,'|',String(detail).slice(0,300));}};

// What is read of the screen after every press.
const READ=()=>{
  const root=document.querySelector('#ees-work-content'),tree=document.querySelector('#ees-run-tree'),T=tree.getBoundingClientRect(),n=v=>Math.round(v*10)/10;
  const box=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {l:n(r.left-T.left),r:n(r.right-T.left),t:n(r.top),b:n(r.bottom),w:n(r.width),h:n(r.height)};};
  const shown=el=>Boolean(el&&getComputedStyle(el).display!=='none'&&el.getBoundingClientRect().width>0);
  // the look of what stands in a place: the frame is the piece's own (a split button's frame is its wrapper's), the
  // words are its first button's, and the fill is the button's unless that is clear and the wrapper's shows through
  const clear=v=>v==='rgba(0, 0, 0, 0)'||v==='transparent';
  const look=el=>{if(!el)return null;const inner=el.matches('button')?el:el.querySelector('button'),c=getComputedStyle(el),ci=getComputedStyle(inner);
    return {label:el.textContent.trim(),frame:c.borderTopWidth+' '+c.borderTopStyle,sides:[c.borderTopWidth,c.borderRightWidth,c.borderBottomWidth,c.borderLeftWidth].join(' '),line:c.borderTopColor,corner:c.borderTopLeftRadius,height:n(el.getBoundingClientRect().height),weight:ci.fontWeight,size:ci.fontSize,ink:ci.color,fill:clear(ci.backgroundColor)?c.backgroundColor:ci.backgroundColor,
      parts:[...el.querySelectorAll('button')].map(b=>{const cb=getComputedStyle(b);return clear(cb.backgroundColor)?c.backgroundColor:cb.backgroundColor;}),plain:inner.hasAttribute('data-quiet'),off:inner.disabled};};
  const token=name=>{const probe=document.createElement('i');probe.style.color=`var(${name})`;tree.appendChild(probe);const value=getComputedStyle(probe).color;probe.remove();return value;};
  const rows=[...tree.querySelectorAll('.ew-run-stage-row,.ew-run-job-row')].map(row=>{
    const acts=[...row.querySelectorAll(':scope>.ew-run-act')],state=row.querySelector(':scope>.ew-run-state');
    return {kind:row.dataset.row,id:row.dataset.nodeId||row.dataset.jobId,row:box(row),slots:acts.map(act=>act.dataset.slot),
      state:box(state),word:state?state.textContent.trim():'',word_left:box(state&&state.lastElementChild)?.l,dot:Boolean(state&&state.querySelector('.ew-vd-dot')),tone:state?.querySelector('.ew-vd-dot')?.dataset.verdict||'',quiet:state?state.hasAttribute('data-quiet'):false,
      run:shown(acts[0])?box(acts[0]):null,person:shown(acts[1])?box(acts[1]):null,run_box:box(acts[0].firstElementChild),person_box:box(acts[1].firstElementChild),
      run_look:shown(acts[0])?look(acts[0].firstElementChild):null,person_look:shown(acts[1])?look(acts[1].firstElementChild):null,row_fill:getComputedStyle(row).backgroundColor,
      run_buttons:[...acts[0].querySelectorAll('button')].map(b=>({action:b.dataset.action||'',label:b.textContent.trim(),disabled:b.disabled,quiet:b.hasAttribute('data-quiet'),box:box(b)})),
      person_buttons:[...acts[1].querySelectorAll('button')].map(b=>({action:b.dataset.action||'',label:b.textContent.trim(),disabled:b.disabled,quiet:b.hasAttribute('data-quiet'),box:box(b)})),
      fold:box(row.querySelector(':scope>.ew-run-fold')),name:box(row.querySelector('strong')),open:row.dataset.row==='stage'?row.parentElement.dataset.open:row.parentElement.dataset.expanded};});
  const summary=root.querySelector('.ew-stage-summary'),view=root.getBoundingClientRect(),sr=summary.getBoundingClientRect();
  const stray=[...tree.querySelectorAll('button[data-action]')].filter(b=>!b.closest('.ew-run-act')&&!['stage_toggle','job_toggle','job_record','job_detail'].includes(b.dataset.action)).map(b=>b.dataset.action+':'+(b.dataset.jobId||b.dataset.nodeId||''));
  const under=[...tree.querySelectorAll('.ew-run-job-under')].map(u=>({id:u.id.replace('job-under-',''),buttons:[...u.querySelectorAll('button')].map(b=>b.dataset.action||(b.hasAttribute('data-none')?'none':'?')),words:[...u.querySelectorAll(':scope>button')].map(b=>b.textContent.trim()),record_left:box(u.querySelector('[data-job-record]'))?.l,last_right:box(u.querySelector(':scope>button:last-of-type'))?.r}));
  const active=document.activeElement,job=active?.closest?.('[data-stage-job]'),stage=active?.closest?.('[data-stage]');
  const cols=getComputedStyle(tree.querySelector('.ew-run-stage-row')).gridTemplateColumns.split(' ').length;
  return {width:n(T.width),layout:cols===5?'wide':cols===4?'under':'stacked',sideways:root.scrollWidth>root.clientWidth+1,rows,stray,under,
    tokens:{accent:token('--ees-accent'),strong:token('--ees-accent-strong'),tint:token('--ees-accent-tint'),line:token('--ees-line-control'),surface:token('--ees-surface-default'),ink:token('--ees-text-primary'),off:token('--ees-surface-muted'),off_line:token('--ees-line-disabled'),off_ink:token('--ees-text-tertiary')},
    focus:active&&active!==document.body?{action:active.dataset?.action||'',id:active.id||'',job:job?.dataset.stageJob||'',stage:stage?.dataset.stage||'',tag:active.tagName,field:active.matches?.('[data-work-input]')||false}:null,
    dark:[...root.querySelectorAll('.ew-stage-run-button')].map(b=>({label:b.textContent.trim(),disabled:b.disabled,action:b.dataset.action,box:{l:n(b.getBoundingClientRect().left-view.left),t:n(b.getBoundingClientRect().top-view.top)}})),
    summary_in_sight:sr.top>=view.top-1&&sr.bottom<=view.bottom+1,summary_gap:n(sr.top-view.top),scrolled:n(root.scrollTop),heights:Object.fromEntries([...tree.querySelectorAll('.ew-run-stage-row,.ew-run-job-row')].map(row=>[row.dataset.nodeId||row.dataset.jobId,n(row.getBoundingClientRect().height)])),menu:Boolean(document.querySelector('#ees-stage-verdict-menu')),state:window.mockState()};
};
const spread=values=>{const list=values.filter(v=>v!==null&&v!==undefined);return list.length?Math.round((Math.max(...list)-Math.min(...list))*10)/10:0;};

// The rules that hold in every state of every screen.
function rules(where,m){
  check(where,'no sideways scroll',!m.sideways);
  check(where,'every row has the two places in order: run, person',m.rows.every(r=>r.slots.join(',')==='run,person'),JSON.stringify(m.rows.filter(r=>r.slots.join(',')!=='run,person').map(r=>r.id)));
  // a kind of button is in its own place and nowhere else
  const wrongRun=m.rows.flatMap(r=>r.run_buttons.filter(b=>b.action&&!RUN.includes(b.action)).map(b=>r.id+':'+b.action)),wrongPerson=m.rows.flatMap(r=>r.person_buttons.filter(b=>b.action&&!PERSON.includes(b.action)).map(b=>r.id+':'+b.action));
  check(where,'the run place holds only what the tool does',!wrongRun.length,wrongRun);
  check(where,'the person place holds only what the person does',!wrongPerson.length,wrongPerson);
  check(where,'nothing that runs or decides is outside the two places',!m.stray.length,m.stray);
  check(where,'under an open row there is no button but 기록 and 작업 화면 열기',m.under.every(u=>u.buttons.every(a=>['job_record','job_detail','none'].includes(a))),JSON.stringify(m.under));
  const jobs=m.rows.filter(r=>r.kind==='job'),stages=m.rows.filter(r=>r.kind==='stage'),withRun=m.rows.filter(r=>r.run),withPerson=m.rows.filter(r=>r.person);
  if(m.layout==='wide'){
    check(where,'wide: the state starts on one line for every row',spread(m.rows.map(r=>r.state.l))===0,spread(m.rows.map(r=>r.state.l)));
    check(where,'wide: the words of the state start on one line, with or without a dot',spread(m.rows.map(r=>r.word_left))===0,JSON.stringify(m.rows.map(r=>[r.id,r.word_left])));
    check(where,'wide: the run place is one column',spread(m.rows.map(r=>r.run.l))===0&&m.rows.every(r=>r.run.w===108),JSON.stringify(m.rows.map(r=>[r.id,r.run.l,r.run.w])));
    check(where,'wide: the person place is one column',spread(m.rows.map(r=>r.person.l))===0&&m.rows.every(r=>r.person.w===108),JSON.stringify(m.rows.map(r=>[r.id,r.person.l,r.person.w])));
    check(where,'wide: the fold is one column',spread(m.rows.filter(r=>r.fold).map(r=>r.fold.l))===0);
    check(where,'wide: the name ends before the state',m.rows.every(r=>!r.name||r.name.r<=r.state.l),JSON.stringify(m.rows.filter(r=>r.name&&r.name.r>r.state.l).map(r=>r.id)));
  }else{
    // under the name: the two places still start on one line each, for stages and jobs alike
    check(where,m.layout+': the run place starts on one line for stages and jobs',spread(withRun.map(r=>r.run.l))===0,JSON.stringify(withRun.map(r=>[r.id,r.run.l])));
    check(where,m.layout+': the person place starts on one line for stages and jobs',spread(withPerson.map(r=>r.person.l))===0,JSON.stringify(withPerson.map(r=>[r.id,r.person.l])));
    check(where,m.layout+': the words of the state start on one line among jobs and among stages',spread(jobs.map(r=>r.word_left))===0&&spread(stages.map(r=>r.word_left))===0,JSON.stringify(m.rows.map(r=>[r.id,r.word_left])));
    check(where,m.layout+': the places stay inside the list',m.rows.every(r=>(!r.run||r.run.r<=m.width)&&(!r.person||r.person.r<=m.width)),JSON.stringify(m.rows.filter(r=>r.person&&r.person.r>m.width).map(r=>[r.id,r.person.r,m.width])));
  }
  // a button fills its place, so every button of one kind has one left edge and one width
  const edges=kind=>m.rows.flatMap(r=>r[kind+'_box']?[[r.id,r[kind+'_box'].l-r[kind].l,r[kind+'_box'].w]]:[]);
  for(const kind of ['run','person'])check(where,'every button of the '+kind+' place starts at its place and is as wide as it',edges(kind).every(([,offset,width])=>Math.abs(offset)<=0.5&&Math.abs(width-108)<=0.5),JSON.stringify(edges(kind)));
  const parts=r=>[r.state,r.run,r.person,r.fold].filter(Boolean),overlap=(a,b)=>a.l<b.r-0.5&&b.l<a.r-0.5&&a.t<b.b-0.5&&b.t<a.b-0.5;
  check(where,'the places of a row do not overlap',m.rows.every(r=>parts(r).every((a,i)=>parts(r).every((b,k)=>i>=k||!overlap(a,b)))),JSON.stringify(m.rows.filter(r=>!parts(r).every((a,i)=>parts(r).every((b,k)=>i>=k||!overlap(a,b)))).map(r=>r.id)));
  check(where,'at most one dark button on the page, and it is the way on with the procedure',m.dark.length<=1&&m.dark.every(b=>['overview_start','stage_next','finish_run'].includes(b.action)),JSON.stringify(m.dark));
  check(where,'the heading row with the dark button is in sight wherever the list is scrolled',m.summary_in_sight,m.scrolled);
  check(where,'a stage row uses only the place of what the tool does',m.rows.filter(r=>r.kind==='stage').every(r=>!r.person_buttons.length));
  check(where,'the record line starts under the job name and the last way on ends at the fold',m.under.every(u=>{const row=m.rows.find(r=>r.id===u.id);return !row||(Math.abs(u.record_left-row.name.l)<=0.5&&(m.layout!=='wide'||Math.abs(u.last_right-row.fold.r)<=8.5));}),JSON.stringify(m.under.map(u=>[u.id,u.record_left,u.last_right])));
  // one way to a job's own screen: in the person place of a job that is done there, else at the end of the opened row
  // revision 4: one shape for every button of the two places, whatever it does and however far the job has got
  const pieces=m.rows.flatMap(r=>['run','person'].flatMap(kind=>r[kind+'_look']?[{row:r.id,kind,...r[kind+'_look']}]:[]));
  const odd=pieces.filter(b=>b.frame!=='1px solid'||b.sides!=='1px 1px 1px 1px'||b.corner!=='6px'||b.height!==32||b.weight!=='500'||b.size!=='13px'||/rgba\(0, 0, 0, 0\)|transparent/.test(b.line));
  check(where,'every button of the two places is one shape: the same frame, corner, height and weight',!odd.length,JSON.stringify(odd.map(b=>[b.row,b.kind,b.label,b.frame,b.corner,b.height,b.weight,b.line])));
  check(where,'a job has one way to its own screen, not two',m.under.every(u=>{const row=m.rows.find(r=>r.id===u.id);return !row||(row.person_buttons.some(b=>b.action==='job_open')?!u.buttons.includes('job_detail'):u.buttons.includes('job_detail'));}),JSON.stringify(m.under));
}
// Revision 4: only the fill says which is which. Read with the pointer away from the list (a button under the pointer
// shows its hover fill).
const rgb=text=>{const v=(text.match(/[\d.]+/g)||[]).map(Number);return /^color\(srgb/.test(text)?v.slice(0,3):v.slice(0,3).map(x=>x/255);};
const luminance=text=>{const [r,g,b]=rgb(text).map(c=>c<=0.03928?c/12.92:((c+0.055)/1.055)**2.4);return 0.2126*r+0.7152*g+0.0722*b;};
const contrast=(a,b)=>{const [hi,lo]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (hi+0.05)/(lo+0.05);};
const far=(a,b)=>Math.max(...rgb(a).map((v,i)=>Math.abs(v-rgb(b)[i])))>=0.02;
function looks(where,m){
  const t=m.tokens,pieces=m.rows.flatMap(r=>['run','person'].flatMap(kind=>r[kind+'_look']?[{row:r.id,kind,row_fill:r.row_fill,...r[kind+'_look']}]:[]));
  const todo=pieces.filter(b=>!b.plain&&!b.off),done=pieces.filter(b=>b.plain&&!b.off),off=pieces.filter(b=>b.off),say=list=>JSON.stringify(list.map(b=>[b.row,b.label,b.fill,b.line,b.ink]));
  const one=list=>new Set(list.map(b=>[b.fill,b.line,b.ink].join('|'))).size<=1;
  check(where,'what is to do now has one look: filled with the accent, framed with the accent',one(todo)&&todo.every(b=>b.line===t.accent&&b.ink===t.strong&&far(b.fill,t.surface)&&b.parts.every(part=>part===b.fill)),say(todo));
  check(where,'what is done and still possible has one look: the plain frame on the surface',one(done)&&done.every(b=>b.fill===t.surface&&b.line===t.line&&b.ink===t.ink),say(done));
  check(where,'a button that is off while the tool runs has the look of a control that is off',off.every(b=>b.fill===t.off&&b.line===t.off_line&&b.ink===t.off_ink),say(off));
  check(where,'the fill of what is to do is not the fill of what is done, nor of the row it stands on',todo.every(b=>far(b.fill,t.surface)&&far(b.fill,t.tint)&&(/rgba\(0, 0, 0, 0\)/.test(b.row_fill)||far(b.fill,b.row_fill))),say(todo));
  const dim=[...todo,...done].filter(b=>contrast(b.ink,b.fill)<4.5).concat(todo.filter(b=>contrast(b.line,t.surface)<3));
  check(where,'the words of every button stand out from its fill (4.5 to 1), and the accent frame from the surface (3 to 1)',!dim.length,say(dim));
}
// What a state means for the buttons: a place shows what can be done now, in the look that says whether it must be.
function meaning(where,m){
  const live=Boolean(m.state.runs[m.state.proc]);
  for(const r of m.rows.filter(row=>row.kind==='job')){
    const run=r.run_buttons[0],person=r.person_buttons[0];
    if(!live){check(where,r.id+': before a round a row has no button',!run&&!person);continue;}
    if(r.word==='실행 실패')check(where,r.id+': a failed run has 다시 실행 standing out in the run place',run&&run.label==='다시 실행'&&!run.quiet&&!run.disabled,JSON.stringify(run));
    if(r.word==='실행 완료')check(where,r.id+': a finished run keeps 다시 실행, quiet, in the run place',run&&run.label==='다시 실행'&&run.quiet,JSON.stringify(run));
    if(r.word==='실행 필요')check(where,r.id+': a job to run has 실행 in the run place',run&&run.label==='실행'&&!run.quiet,JSON.stringify(run));
    if(r.word==='실행 중')check(where,r.id+': a running job has its button off, in the run place',run&&run.label==='실행 중'&&run.disabled,JSON.stringify(run));
    if(r.word==='확인 필요')check(where,r.id+': a person\'s job to do has its button in the person place',person&&!person.quiet,JSON.stringify(person));
    if(r.word==='판정 필요')check(where,r.id+': a result waiting for a person has a button in the person place',person&&!person.quiet,JSON.stringify(person));
    if(person&&person.label==='판정 바꾸기')check(where,r.id+': an answer that settles the job is quiet in its place; one that does not stands out',person.quiet===['ok','cond'].includes(r.tone),JSON.stringify([r.tone,person.quiet]));
  }
}

(async()=>{
  const browser=await chromium.launch();
  const open=async(width,height,screen='')=>{const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>check('page','no script error',false,e));await page.goto('file://'+path.resolve(file)+(screen?'#screen='+screen:''));await page.evaluate(()=>document.fonts.ready);return page;};
  // 1. every screen at every size
  for(const [w,h] of SIZES)for(const id of SCREENS){
    const page=await open(w,h,id),where=`${id}@${w}`,m=await page.evaluate(READ);
    check(where,'the screen the strip names',m.state.where===id,m.state.where);
    rules(where,m);meaning(where,m);looks(where,m);
    if(id==='SL6')check(where,'시작 is off and nothing else can be pressed in the list',m.dark.length===1&&m.dark[0].disabled&&m.rows.every(r=>!r.run_buttons.length&&!r.person_buttons.length));
    if(id==='SL7'){const s=m.rows.find(r=>r.id==='u4');check(where,'an open stage with two jobs to run has 모두 실행 in the run place',s.run_buttons[0]?.label==='모두 실행'&&!s.person_buttons.length,JSON.stringify(s.run_buttons));}
    if(id==='SL8'){
      const by=Object.fromEntries(m.rows.map(r=>[r.id,r]));
      check(where,'a job with both: 다시 실행 in the run place and 판정 선택 in the person place',by.mc.run_buttons[0]?.label==='다시 실행'&&by.mc.person_buttons.map(b=>b.label).join()==='판정 선택');
      check(where,'a check list has no button and says how many are ticked',!by.md.run_buttons.length&&!by.md.person_buttons.length&&by.md.word==='1 / 3');
      check(where,'a person\'s job with its own words offers its usual answer',by.me.person_buttons[0]?.label==='승인');
      check(where,'a job done on its own screen has 작업 화면 열기 in the person place',by.mi.person_buttons.map(b=>b.label).join()==='작업 화면 열기'&&!by.mi.run_buttons.length);
      check(where,'jobs the tool runs first have 실행 and nothing yet for the person',['mg','mh'].every(id=>by[id].run_buttons[0]?.label==='실행'&&!by[id].person_buttons.length));
    }
    if(shots&&[1920,1366,420].includes(w)||shots&&id==='SL8'){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,`${id}-${w}x${h}.png`)});}
    await page.close();
  }
  // 2. from the first screen to 끝내기, pressing only what is drawn
  const click=async(page,selector)=>{const el=page.locator(selector).first();await el.scrollIntoViewIfNeeded();await el.click();};
  const act=(job,place)=>`[data-stage-job="${job}"] [data-slot="${place}"] button:not(:disabled)`;
  const settled=async(page,job,word)=>page.waitForFunction(([id,want])=>document.querySelector(`[data-stage-job="${id}"] [data-decision-status]`)?.textContent.trim()===want,[job,word]);
  let heights=null;
  // the pointer away from the list and every fill at rest (a button fades between its fills), so a look is read as it stays
  const calm=async page=>{await page.mouse.move(1,1);await page.waitForFunction(()=>!document.getAnimations().some(a=>a.playState==='running'),null,{timeout:2000}).catch(()=>{});};
  const after=async(page,where,{folds=null,job=''}={})=>{
    await calm(page);
    const m=await page.evaluate(READ);rules(where,m);meaning(where,m);looks(where,m);
    // a press that folds nothing changes no row's height: nothing below the pointer moves when a button comes or goes
    if(folds&&heights){const moved=Object.keys(m.heights).filter(id=>id in heights&&Math.abs(heights[id]-m.heights[id])>0.5);check(where,'no row changed its height',!moved.length,JSON.stringify(moved.map(id=>[id,heights[id],m.heights[id]])));}
    heights=m.heights;
    if(folds)check(where,'nothing folded or unfolded by itself',JSON.stringify(m.state.open)===JSON.stringify(folds.open)&&JSON.stringify(m.state.jobs)===JSON.stringify(folds.jobs),JSON.stringify([m.state.open,m.state.jobs]));
    if(job)check(where,'the focus stays with the job that was acted on (or in a field), never on a button of another job',!m.focus||m.focus.field||m.focus.job===job||m.focus.id==='ees-work-content',JSON.stringify(m.focus));
    return m;
  };
  for(const [w,h] of [[1920,1080],[1366,768],[640,900],[360,740]]){
    // the simple procedure
    let page=await open(w,h),where=`flow fw@${w}`,m=await after(page,where+' first');
    check(where,'first screen: every stage folded, one 시작',m.rows.every(r=>r.open==='false')&&m.dark.map(b=>b.label).join()==='시작');
    await click(page,'[data-action=overview_start]');m=await after(page,where+' 시작');
    check(where,'시작 unfolds the first stage and the focus is on the first job\'s name, not on a button that decides or runs',m.state.open.join()==='s1'&&m.focus?.action==='job_toggle'&&m.focus.job==='a',JSON.stringify(m.focus));
    const place={};const remember=(m,when)=>{for(const r of m.rows){for(const kind of ['run','person']){const b=r[kind+'_box'];if(!b)continue;const key=r.id+'/'+kind,at=Math.round(b.l-r.row.r);if(key in place)check(where,key+' keeps its place through the states of the job ('+when+')',place[key]===at,place[key]+' -> '+at);place[key]=at;}}};
    remember(m,'시작');
    let folds={open:m.state.open,jobs:m.state.jobs};
    {const usual=page.locator('[data-stage-job=a] [data-action=job_decide]').first();await usual.scrollIntoViewIfNeeded();const at=await usual.boundingBox();await page.mouse.click(at.x+at.width/2,at.y+at.height/2);await page.mouse.click(at.x+at.width/2,at.y+at.height/2);}
    await settled(page,'a','적합');m=await after(page,where+' a 적합',{folds,job:'a'});remember(m,'a 적합');
    check(where,'a second press right after 적합 does not open the menu that now stands in its place',!m.menu);
    check(where,'an answered job keeps a quiet 판정 바꾸기 where 적합 was',m.rows.find(r=>r.id==='a').person_buttons[0]?.label==='판정 바꾸기');
    await click(page,act('b','run'));await calm(page);m=await page.evaluate(READ);check(where,'while it runs the button is off in the same place',m.rows.find(r=>r.id==='b').run_buttons[0]?.disabled===true);looks(where+' b 실행 중',m);rules(where+' b 실행 중',m);remember(m,'b 실행 중');
    await settled(page,'b','실행 완료');m=await after(page,where+' b 실행 완료',{folds,job:'b'});remember(m,'b 실행 완료');
    // a second press right after the run ended lands on 다시 실행 in the same place: it must not run the job again
    await page.locator(act('b','run')).first().click();await page.waitForTimeout(120);m=await page.evaluate(READ);
    check(where,'a press right after a run ended does not run the job again',m.rows.find(r=>r.id==='b').word==='실행 완료',m.rows.find(r=>r.id==='b').word);
    check(where,'when the open stage is done the dark button above the list reads 이어서 하기, and the stage row has no button',m.dark.map(b=>b.label).join()==='이어서 하기'&&!m.rows.find(r=>r.id==='s1').person_buttons.length&&!m.rows.find(r=>r.id==='s1').run_buttons.length,JSON.stringify(m.dark));
    const next=page.locator('.ew-stage-summary [data-action=stage_next]').first(),spot=await next.boundingBox();
    await page.mouse.click(spot.x+spot.width/2,spot.y+spot.height/2);await page.mouse.click(spot.x+spot.width/2,spot.y+spot.height/2);
    m=await after(page,where+' 이어서 하기');
    check(where,'이어서 하기 folds the finished stage and unfolds the next; a second press at once does nothing more',m.state.open.join()==='s2'&&!m.dark.length&&Object.keys(m.state.runs.fw.jobs).filter(id=>m.state.runs.fw.jobs[id].ran||m.state.runs.fw.jobs[id].verdict).sort().join()==='a,b',JSON.stringify([m.state.open,m.dark]));
    await page.waitForTimeout(600);folds={open:m.state.open,jobs:m.state.jobs};
    await click(page,act('c','run'));await settled(page,'c','실행 완료');m=await after(page,where+' c',{folds,job:'c'});remember(m,'c');
    await click(page,act('d','person'));await settled(page,'d','적합');m=await after(page,where+' d',{folds,job:'d'});remember(m,'d');
    await click(page,'.ew-stage-summary [data-action=stage_next]');await page.waitForTimeout(600);m=await after(page,where+' 이어서 하기 2');folds={open:m.state.open,jobs:m.state.jobs};
    await click(page,act('e','run'));await settled(page,'e','실행 완료');await click(page,act('f','person'));await settled(page,'f','적합');m=await after(page,where+' 끝',{folds,job:'f'});remember(m,'끝');
    check(where,'when every job is settled the one dark button is 끝내기',m.dark.map(b=>b.label).join()==='끝내기');
    // 시작 comes to stand where 끝내기 stood (a little lower, under the line of the round that ended): a second press
    // anywhere on that spot must not start a round
    const end=await page.locator('[data-action=finish_run]').first().boundingBox();await page.mouse.click(end.x+end.width/2,end.y+end.height/2+10);
    m=await after(page,where+' 끝내기');
    await page.mouse.click(end.x+end.width/2,end.y+end.height/2+10);await page.mouse.click(end.x+end.width/2,end.y+end.height/2+24);
    check(where,'a second press right after 끝내기 does not start a round with 시작, which now stands there',!(await page.evaluate(()=>window.mockState().runs.fw)));
    check(where,'끝내기: the first screen again, every stage folded, the focus on the screen itself',m.dark.map(b=>b.label).join()==='시작'&&m.rows.every(r=>r.open==='false')&&m.focus?.id==='ees-work-content',JSON.stringify(m.focus));
    await page.close();
    // the procedure with every kind of job
    page=await open(w,h);where=`flow mix@${w}`;
    await click(page,'[data-action=workflow][data-workflow-id=mix]').catch(async()=>{await page.evaluate(()=>document.querySelector('[data-action=workflow][data-workflow-id=mix]').click());});
    m=await after(page,where+' first');check(where,'the procedure with every kind of job opens folded with one 시작',m.state.proc==='mix'&&m.dark.map(b=>b.label).join()==='시작');
    await click(page,'[data-action=overview_start]');m=await after(page,where+' 시작');
    check(where,'시작 opens the job that asks for values with its field ready',m.state.jobs.join()==='ma'&&m.focus?.field===true,JSON.stringify(m.focus));
    // the answer goes with the values: without a value the job must have, the answer is not taken and the field says so
    await click(page,act('ma','person'));m=await page.evaluate(READ);
    check(where,'적합 without a value the job must have is not taken; the field says so and has the focus',m.rows.find(r=>r.id==='ma').word==='확인 필요'&&m.focus?.field===true&&await page.evaluate(()=>document.querySelector('#job-values-ma .ew-vd-ask-error')?.textContent)==='값을 넣어 주세요');
    await page.keyboard.type('ees-app-01');
    const place2={};const remember2=(m,when)=>{for(const r of m.rows){for(const kind of ['run','person']){const b=r[kind+'_box'];if(!b)continue;const key=r.id+'/'+kind,at=Math.round(b.l-r.row.r);if(key in place2)check(where,key+' keeps its place through the states of the job ('+when+')',place2[key]===at,place2[key]+' -> '+at);place2[key]=at;}}};
    remember2(m,'시작');
    await click(page,act('ma','person'));await settled(page,'ma','적합');m=await after(page,where+' ma',{job:'ma'});remember2(m,'ma');
    check(where,'what was typed is still there after the answer',await page.evaluate(()=>document.querySelector('#job-values-ma [data-work-input]')?.value)==='ees-app-01');
    await click(page,act('mb','run'));await settled(page,'mb','실행 완료');m=await after(page,where+' mb',{job:'mb'});remember2(m,'mb');
    await click(page,act('mc','run'));await settled(page,'mc','판정 필요');m=await after(page,where+' mc ran',{job:'mc'});remember2(m,'mc ran');
    check(where,'after the tool ran, 판정 선택 appears in the person place and 다시 실행 stays in the run place',m.rows.find(r=>r.id==='mc').person_buttons[0]?.label==='판정 선택'&&m.rows.find(r=>r.id==='mc').run_buttons[0]?.label==='다시 실행');
    // the menu opens under the control that asked for it, and Escape gives the focus back
    await click(page,act('mc','person'));
    let menu=await page.evaluate(()=>{const menu=document.querySelector('#ees-stage-verdict-menu'),trigger=document.querySelector('[data-stage-job=mc] [data-action=job_verdict]'),panel=document.querySelector('#ees-work-panel');if(!menu)return null;const a=menu.getBoundingClientRect(),b=trigger.getBoundingClientRect(),p=panel.getBoundingClientRect();return {below:a.top>=b.bottom-1||a.bottom<=b.top+1,near:Math.abs(a.right-b.right)<=1||a.left>=p.left,inside:a.left>=p.left&&a.right<=p.right+1&&a.bottom<=p.bottom+1,options:[...menu.querySelectorAll('[role=menuitemradio]')].map(o=>o.textContent.trim()),focus:document.activeElement?.getAttribute('role')};});
    check(where,'the verdict menu opens by its control, inside the panel, with the answers',menu&&menu.below&&menu.inside&&menu.options.join()==='적합,미흡,판단 불가'&&menu.focus==='menuitemradio',JSON.stringify(menu));
    await page.keyboard.press('Escape');m=await page.evaluate(READ);check(where,'Escape closes the menu and the focus is back on its control',!m.menu&&m.focus?.action==='job_verdict'&&m.focus.job==='mc',JSON.stringify(m.focus));
    await click(page,act('mc','person'));await click(page,'#ees-stage-verdict-menu [data-word=ok]');await settled(page,'mc','적합');m=await after(page,where+' mc 적합',{job:'mc'});remember2(m,'mc 적합');
    await click(page,'.ew-stage-summary [data-action=stage_next]');await page.waitForTimeout(600);m=await after(page,where+' 이어서 하기');check(where,'이어서 하기 opens the next stage and folds the finished one',m.state.open.join()==='m2');
    for(const item of ['k1','k2','k3']){await click(page,`[data-stage-job=md] [data-item-id=${item}]`);await page.waitForFunction(id=>!document.querySelector(`[data-stage-job=md] input[data-item-id=${id}]`),item);}
    m=await after(page,where+' md',{job:'md'});check(where,'a ticked list is done without a button',m.rows.find(r=>r.id==='md').word==='완료'&&!m.rows.find(r=>r.id==='md').person_buttons.length);
    await click(page,act('me','person'));await settled(page,'me','승인');m=await after(page,where+' me',{job:'me'});remember2(m,'me');
    // changing the answer: the same place, the menu with every answer and the one that holds (after the half second in
    // which a second press on the place of the answer is not taken)
    await page.waitForTimeout(600);await click(page,act('me','person'));menu=await page.evaluate(()=>[...document.querySelectorAll('#ees-stage-verdict-menu [role=menuitemradio]')].map(o=>[o.textContent.trim(),o.getAttribute('aria-checked')]));
    check(where,'판정 바꾸기 opens every answer with the one that holds',JSON.stringify(menu)===JSON.stringify([['승인','true'],['조건부 승인','false'],['미승인','false']]),JSON.stringify(menu));
    await click(page,'#ees-stage-verdict-menu [data-word=cond]');await settled(page,'me','조건부 승인');m=await after(page,where+' me 조건부 승인',{job:'me'});remember2(m,'me 바꿈');
    await click(page,act('mf','run'));await settled(page,'mf','실행 완료');m=await after(page,where+' mf',{job:'mf'});remember2(m,'mf');
    await click(page,'.ew-stage-summary [data-action=stage_next]');await page.waitForTimeout(600);m=await after(page,where+' 이어서 하기 2');
    check(where,'an open stage with two jobs to run has 모두 실행 in the run place of its row',m.rows.find(r=>r.id==='m3').run_buttons.map(b=>b.label).join()==='모두 실행');
    folds={open:m.state.open,jobs:m.state.jobs};
    await click(page,'[data-stage=m3] [data-action=stage_run]');m=await page.evaluate(READ);check(where,'while the stage runs its button is off in the same place',m.rows.find(r=>r.id==='m3').run_buttons[0]?.label==='실행 중'&&m.rows.find(r=>r.id==='m3').run_buttons[0].disabled);
    await settled(page,'mh','판정 필요');await settled(page,'mg','판정 필요');await page.waitForFunction(()=>!window.mockState().stageRun);m=await after(page,where+' 모두 실행',{folds});remember2(m,'모두 실행');
    check(where,'after the stage ran: 목록 확정 and 작업 화면 열기 in the person place, 다시 실행 quiet in the run place, no stage button',m.rows.find(r=>r.id==='mg').person_buttons[0]?.label==='목록 확정'&&m.rows.find(r=>r.id==='mh').person_buttons[0]?.label==='작업 화면 열기'&&['mg','mh'].every(id=>m.rows.find(r=>r.id===id).run_buttons[0]?.quiet)&&!m.rows.find(r=>r.id==='m3').run_buttons.length);
    await click(page,act('mg','person'));await settled(page,'mg','완료');m=await after(page,where+' mg',{folds,job:'mg'});
    await click(page,act('mh','person'));await settled(page,'mh','완료');m=await after(page,where+' mh',{folds,job:'mh'});remember2(m,'mh');
    check(where,'a job done on its own screen keeps 작업 화면 열기 in the same place, quiet',m.rows.find(r=>r.id==='mh').person_buttons[0]?.label==='작업 화면 열기'&&m.rows.find(r=>r.id==='mh').person_buttons[0].quiet);
    await click(page,act('mi','person'));await settled(page,'mi','완료');
    m=await after(page,where+' 끝',{folds,job:'mi'});check(where,'every kind of job done: 끝내기, in sight without scrolling back',m.dark.map(b=>b.label).join()==='끝내기'&&m.summary_in_sight);
    await click(page,'[data-action=finish_run]');m=await after(page,where+' 끝내기');check(where,'끝내기 returns to the first screen',m.dark.map(b=>b.label).join()==='시작'&&!m.state.runs.mix);
    await page.close();
  }
  // an answer that does not settle the job: said in red on the job and on its stage, and the way to change it stands out
  {
    const page=await open(1366,768,'SL2'),where='poor answer@1366';
    await click(page,'[data-stage-job=a] [data-action=job_verdict]');await click(page,'#ees-stage-verdict-menu [data-word=bad]');await settled(page,'a','미흡');
    const m=await page.evaluate(READ);rules(where,m);meaning(where,m);
    const a=m.rows.find(r=>r.id==='a'),stage=m.rows.find(r=>r.id==='s1');
    check(where,'미흡: red on the job, 미흡 1 on its stage, and 판정 바꾸기 standing out in the person place',a.tone==='bad'&&stage.word==='미흡 1'&&a.person_buttons[0]?.label==='판정 바꾸기'&&!a.person_buttons[0].quiet,JSON.stringify([a.tone,stage.word,a.person_buttons]));
    check(where,'the round cannot be finished while an answer is poor',!m.dark.length);
    await page.close();
  }
  // 3. folds are the person's: a press on a row outside its places, and the places themselves
  {
    const page=await open(1366,768,'SL8'),where='folds@1366';let m=await page.evaluate(READ);
    const row=await page.locator('[data-stage-job=mb] .ew-run-state').boundingBox();await page.mouse.click(row.x+4,row.y+row.height/2);m=await page.evaluate(READ);
    check(where,'a press on the state of a row unfolds that row and nothing else',m.state.jobs.join()==='mb'&&m.state.open.join()==='m1,m2,m3');
    const empty=await page.locator('[data-stage-job=mb] [data-slot=person]').boundingBox();await page.mouse.click(empty.x+empty.width/2,empty.y+empty.height/2);m=await page.evaluate(READ);
    check(where,'a press on an empty place does nothing',m.state.jobs.join()==='mb');
    rules(where+' open',m);
    check(where,'the opened row shows its record line, 기록 and 작업 화면 열기, and its buttons are still on the row',m.under.length===1&&m.under[0].words.join()==='기록,작업 화면 열기'&&m.rows.find(r=>r.id==='mb').run_buttons[0]?.label==='다시 실행');
    await click(page,'[data-stage-job=mb] [data-action=job_record]');m=await page.evaluate(READ);rules(where+' record',m);
    check(where,'기록 shows the record under the line',await page.evaluate(()=>Boolean(document.querySelector('#job-under-mb #job-record-mb'))));
    await click(page,'[data-stage=m2] .ew-run-stage-toggle');m=await page.evaluate(READ);check(where,'folding one stage leaves the others and the open job as they were',m.state.open.join()==='m1,m3'&&m.state.jobs.join()==='mb');
    // a job that is done on its own screen has its way there on the row, and not a second one under it
    await click(page,'[data-stage-job=mi] .ew-run-job-toggle');m=await page.evaluate(READ);rules(where+' own screen',m);
    check(where,'under a job done on its own screen there is only 기록',m.under.find(u=>u.id==='mi')?.words.join()==='기록');
    await page.close();
  }
  // the heading row stays in sight: scrolled to the end of a long list, the dark button is still there
  for(const [w,h,id] of [[1366,768,'SL7'],[420,800,'SL8'],[360,740,'SL5']]){
    const page=await open(w,h,id),where=`sticky ${id}@${w}`;
    await page.evaluate(()=>{const c=document.querySelector('#ees-work-content');c.scrollTop=c.scrollHeight;});
    const m=await page.evaluate(READ);check(where,'scrolled to the end, the heading row is in sight at the top edge, with nothing showing above it',m.scrolled>60?m.summary_in_sight&&Math.abs(m.summary_gap)<=1:true,JSON.stringify([m.scrolled,m.summary_gap]));rules(where,m);
    if(shots)await page.screenshot({path:path.join(shots,`${id}-scrolled-${w}x${h}.png`)});
    await page.close();
  }
  await browser.close();
  const sha256=require('crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const summary={mock:path.basename(file),sha256,revision:4,sizes:SIZES.map(s=>s.join('x')),screens:SCREENS,checks:results.length,passed:results.length-failures,failed:failures};
  // one line for each kind of check and how often it held, so the report stays small
  const kinds={};for(const r of results){const k=r.what.replace(/^[a-z0-9]+(\/(run|person))?: ?/,'').replace(/ \(.*\)$/,'');kinds[k]=kinds[k]||{held:0,failed:0};kinds[k][r.ok?'held':'failed']++;}
  fs.writeFileSync(reportFile,JSON.stringify({summary,sha256,failed:results.filter(r=>!r.ok),kinds},null,1)+'\n');
  console.log(`checks ${results.length}, failed ${failures}`);process.exit(failures?1:0);
})();
