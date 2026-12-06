const test=require('node:test'),assert=require('node:assert/strict');
const {renderer,run,controller,deferred,launcherSource}=require('./ees_workspace_ui_fixture.cjs');
function html(source,values={}){const context=renderer(values);return run(context,source);}
test('controller fixture exercises the same command and read boundaries with LF and Windows CRLF',async()=>{for(const newline of ['\n','\r\n']){const source=launcherSource.replace(/\r?\n/g,newline),h=controller(source);h.api.setState({run:{revision:4}});await h.api.command({action:'save_inputs',run_id:'r',inputs:{value:false}});assert.equal(h.calls[0].body.expected_revision,4);assert.equal(h.calls[0].body.inputs.value,false);await h.api.refresh();assert.ok(h.calls.some(call=>call.url.startsWith('/api/ees-work/workspace?')));}});
test('controller fixture fails directly when its required injection marker is missing or duplicated',()=>{const marker='  schedule();\n})();',source=launcherSource.replace(/\r\n?/g,'\n');assert.throws(()=>controller(source.replace(marker,'  schedule();\n})() ;')),/exactly one injection marker/);assert.throws(()=>controller(source.replace(marker,marker+'\n'+marker)),/exactly one injection marker/);assert.throws(()=>controller(source.replace('dialog,closeDialog}=workUI;','dialog,closeDialog}=missingUI;')),/exactly one injection marker/);});
test('unknown partial failed and excluded states never render completion',()=>{for(const status of ['unknown','partial','failed','excluded','missed']){const out=html('workStatusHTML(status)',{status});assert.doesNotMatch(out,/>완료</);assert.match(out,new RegExp('data-status="'+status+'"'));}});
test('all eight declared input kinds render typed named accessible controls',()=>{for(const type of ['text','number','datetime','single','multi','list','person','boolean']){const out=html('workInputHTML(field,undefined)',{field:{id:'value',name:'입력',type,required:true,options:['x']}});assert.match(out,/name="value"/);assert.match(out,/required/);assert.match(out,/for="ew-run-value"/);}});
test('boolean false number zero and typed enum values survive input rendering',()=>{assert.match(html('workInputHTML({id:"b",type:"boolean"},false)'),/value="false" selected/);assert.match(html('workInputHTML({id:"n",type:"number"},0)'),/value="0"/);assert.match(html('workInputHTML({id:"s",type:"single",options:[0,false]},false)'),/value="false" selected/);});
test('form reading distinguishes unset from false zero and empty multiselect',()=>{const fields=[['b','boolean','false'],['n','number','0'],['s','single','false'],['empty','text','']].map(([name,type,value])=>({name,value,dataset:{inputType:type}}));fields.push({name:'multi',selectedOptions:[],dataset:{inputType:'multi'}});const value=html('workReadInputs(form)',{form:{querySelectorAll:()=>fields}});assert.equal(value.b,false);assert.equal(value.n,0);assert.equal(value.s,false);assert.equal(value.empty,undefined);assert.equal(value.multi.length,0);});
function authoredInputField(name,type,schema,value,extra={}){return {name,value,setCustomValidity(message){this.validationMessage=message;},...extra,dataset:{inputType:type,authoredSchema:JSON.stringify(schema),authoredRequired:'false',valuePresent:'false',...extra.dataset}};}
function readAuthoredInputs(fields,nulls=[],presence=[]){return JSON.parse(JSON.stringify(html('workReadInputs(form)',{form:{querySelectorAll:selector=>selector==='[data-authored-null-for]'?nulls:selector==='[data-authored-present-for]'?presence:fields}})));}
test('authored schema controls show questions and typed option labels without changing legacy controls',()=>{
 const field={id:'choice',name:'문서 종류',question:'무슨 문서를 찾을까요?',type:'multi',required:true,authored_schema:{type:'array',items:{type:'integer',enum:[0,2]}},options:[{value:0,label:'영점'},{value:2,label:'둘'}]};
 const out=html('workInputHTML(field,[0])',{field});assert.match(out,/무슨 문서를 찾을까요/);assert.match(out,/value="0" selected>영점/);assert.match(out,/data-authored-schema/);assert.match(out,/ multiple/);
 assert.doesNotMatch(html('workInputHTML({id:"legacy",type:"list"},[1])'),/data-authored-schema/);
 assert.match(html('workInputHTML({id:"n",type:"number",authored_schema:{type:"number"}},0.5)'),/step="any"/);
 assert.match(html('workInputHTML({id:"i",type:"number",authored_schema:{type:"integer"}},0)'),/step="1"/);
});
test('authored input parsing preserves float bool typed Literal primitive lists and nullable values',()=>{
 const fields=[authoredInputField('float','number',{type:'number'},'1.25'),authoredInputField('bool','boolean',{type:'boolean'},'false'),authoredInputField('literal','single',{type:'integer',enum:[0,2]},'0'),authoredInputField('literal_bool','single',{type:'boolean',enum:[true,false]},'false'),authoredInputField('array','list',{type:'array',items:{type:'number'}},'1\n2.5\n0'),authoredInputField('flags','list',{type:'array',items:{type:'boolean'}},'예\n아니요'),authoredInputField('optional','text',{anyOf:[{type:'string'},{type:'null'}]},''),authoredInputField('unset','number',{anyOf:[{type:'number'},{type:'null'}]},''),authoredInputField('typed_multi','multi',{type:'array',items:{type:'integer',enum:[0,2]}},'',{selectedOptions:[{value:'0'},{value:'2'}]})];
 const value=readAuthoredInputs(fields,[{dataset:{authoredNullFor:'optional'},checked:true}]);
 assert.deepEqual(value,{float:1.25,bool:false,literal:0,literal_bool:false,array:[1,2.5,0],flags:[true,false],optional:null,typed_multi:[0,2]});
 const rendered=html('workInputHTML({id:"optional",type:"text",required:true,authored_schema:{anyOf:[{type:"string"},{type:"null"}]}},null)');assert.match(rendered,/data-authored-null-for="optional"[^>]* checked/);assert.doesNotMatch(rendered,/<input[^>]*data-work-input[^>]* required/);
});
test('authored parsing rejects invalid scalar and list members using native validity while optional legacy remains unchanged',()=>{
 for(const [type,schema,value] of [['number',{type:'integer'},'1.5'],['number',{type:'number'},'NaN'],['boolean',{type:'boolean'},'0'],['single',{type:'integer',enum:[1,2]},'"1"'],['list',{type:'array',items:{type:'boolean'}},'예\n0'],['list',{type:'array',items:{type:'integer'}},'1\n2.5']]){
  const field=authoredInputField('field',type,schema,value);assert.throws(()=>readAuthoredInputs([field]));assert.match(field.validationMessage,/입력/);
 }
 const required=authoredInputField('required','text',{type:'string',minLength:1},'');required.dataset.authoredRequired='true';assert.throws(()=>readAuthoredInputs([required]),/입력/);
 required.value='fixed';assert.equal(readAuthoredInputs([required]).required,'fixed');assert.equal(required.validationMessage,'');
});
test('authored required arguments accept schema-valid empty values and optional presence distinguishes omission',()=>{
 const fields=[authoredInputField('text','text',{type:'string'},'',{dataset:{authoredRequired:'true'}}),authoredInputField('list','list',{type:'array',items:{type:'string'}},'',{dataset:{authoredRequired:'true'}}),authoredInputField('nullable','text',{anyOf:[{type:'string'},{type:'null'}]},'',{dataset:{authoredRequired:'true'}})];
 assert.deepEqual(readAuthoredInputs(fields,[{dataset:{authoredNullFor:'nullable'},checked:true}]),{text:'',list:[],nullable:null});
 for(const field of [{id:'text',type:'text',authored_schema:{type:'string'}},{id:'list',type:'list',authored_schema:{type:'array',items:{type:'string'}}},{id:'choices',type:'multi',authored_schema:{type:'array',items:{type:'string',enum:['x']}},options:['x']}])assert.doesNotMatch(html('workInputHTML({...field,required:true},value)',{field,value:field.type==='text'?'':[]}),/<(?:input|select|textarea)[^>]* required(?:[ >])/);
 const optional=authoredInputField('optional','text',{type:'string'},''),present={name:'optional',dataset:{authoredPresentFor:'optional'},checked:false};
 assert.deepEqual(readAuthoredInputs([optional,present],[],[present]),{});present.checked=true;assert.deepEqual(readAuthoredInputs([optional,present],[],[present]),{optional:''});
 optional.value='typed';present.checked=false;assert.deepEqual(readAuthoredInputs([optional,present],[],[present]),{});
 const optionalNumber=authoredInputField('number','number',{type:'integer',minimum:2},'1.5',{dataset:{authoredDisabled:'false'}}),numberPresence={dataset:{authoredPresentFor:'number'},checked:false};assert.deepEqual(readAuthoredInputs([optionalNumber],[],[numberPresence]),{});assert.equal(optionalNumber.disabled,true);numberPresence.checked=true;assert.throws(()=>readAuthoredInputs([optionalNumber],[],[numberPresence]));assert.equal(optionalNumber.disabled,false);numberPresence.checked=false;assert.deepEqual(readAuthoredInputs([optionalNumber],[],[numberPresence]),{});assert.equal(optionalNumber.validationMessage,'');
 assert.match(html('workInputHTML({id:"o",type:"text",authored_schema:{type:"string"}},undefined)'),/data-authored-present-for="o"[^>]*>값 지정/);
 assert.match(html('workInputHTML({id:"o",type:"text",authored_schema:{type:"string"}},"")'),/data-authored-present-for="o"[^>]* checked/);
 const limited=authoredInputField('limited','list',{type:'array',items:{type:'string'},minItems:1},'',{dataset:{authoredRequired:'true'}});assert.throws(()=>readAuthoredInputs([limited]),/입력/);
});
test('authored primitive list controls use lines and preserve unchanged array defaults before typed edits',()=>{
 const numbers=html('workInputHTML({id:"numbers",type:"list",authored_schema:{type:"array",items:{type:"number"}}},[1,2.5])');assert.match(numbers,/placeholder="한 줄에 하나씩 입력"[^>]*>1\n2.5<\/textarea>/);assert.doesNotMatch(numbers,/>\[1,2.5\]<\/textarea>/);
 const flags=html('workInputHTML({id:"flags",type:"list",authored_schema:{type:"array",items:{type:"boolean"}}},[true,false])');assert.match(flags,/>예\n아니요<\/textarea>/);assert.match(flags,/각 줄|한 줄에 예 또는 아니요/);
 assert.deepEqual(readAuthoredInputs([authoredInputField('text','list',{type:'array',items:{type:'string'}},'true\n0\n 설계서 ')]),{text:['true','0',' 설계서 ']});
 assert.deepEqual(readAuthoredInputs([authoredInputField('flags','list',{type:'array',items:{type:'boolean'}},'true\nFALSE')]),{flags:[true,false]});
 const original=authoredInputField('text','list',{type:'array',items:{type:'string'}},'',{dataset:{authoredListValue:'[""]',authoredListText:''}});assert.deepEqual(readAuthoredInputs([original]),{text:['']});original.value='수정\n완료';assert.deepEqual(readAuthoredInputs([original]),{text:['수정','완료']});
});
function authoredExecutionData(){
 const tool={id:'authored-docs',source:'authored',state:'available',can_use:true,name:'기록 당시 도구',version:1,input_schema:{type:'object',properties:{kinds:{type:'array',items:{type:'string',enum:['design','test']}}}},input_ui:{kinds:{label:'찾을 문서',question:'찾을 문서를 선택해 주세요',option_labels:{design:'설계서',test:'테스트 결과'}}},output_ui:{kind:'list',path:'documents',fields:[{path:'document.title',role:'title',label:'제목'},{path:'kind',role:'category',label:'종류'},{path:'url',role:'url',label:'문서 열기'},{path:'private',role:'text',label:'숨은 항목',hidden:true}]}};
 const node={id:'j',type:'j',parent:'t',name:'필수 문서 확인',mode:'tool',result_block:'human_confirm',human_confirmation:true,shared_tool_id:tool.id,instructions:'기록 당시 확인 기준',argument_bindings:{kinds:{constant:['design','test']}}},definition={id:'w',name:'검증 절차',nodes:{p:{id:'p',type:'p',children:['t']},t:{id:'t',type:'t',parent:'p',name:'문서 점검',children:['j']},j:node}};
 const attempt={id:'a1',job_id:'j',number:1,status:'succeeded',created_at:'2026-11-05T13:10:00Z',finished_at:'2026-11-05T13:10:01.200Z',inputs:{kinds:['design','test']},snapshot:{job:structuredClone(node),shared_tool:structuredClone(tool),arguments:{kinds:['design','test']}},result:{source:'authored',status:'succeeded',completeness:'complete',items:[{id:'row-1',row:{document:{title:'기록 당시 문서'},kind:'설계서',url:'https://example.test/doc',private:'숨기기로 정한 값'}}],count:1}};
 return {tool,attempt,node,data:{capabilities:{actor_id:'actor'},workflow:{id:'w',published_version:1,published:definition},operations:{shared_tools:[tool]},people:[{id:'actor',name:'확인 담당자'}],run:{id:'r',name:'진행 24',status:'open',definition,inputs:{kinds:['changed']},shared_tools:[structuredClone(tool)],attempts:[attempt],jobs:{j:{status:'awaiting_confirmation',current_attempt:'a1',attempt_id:'a1',result_revision:1,result:attempt.result,can_execute:true,can_decide:true,decisions:{}}}}}};
}
// The procedure screen (2026-12-01, design mock 24 revision 2) with the stage of these fixtures unfolded: the card of a
// job run by a written tool is drawn under its stage's row as it was drawn on the stage screen.
const authoredScreen=(data,selection={})=>html('workRunTreeHTML(data,selection)',{data,selection:{...selection,stage_open:['t']}});
test('authored execution rows use frozen metadata and whole-job verdict with no item selection',()=>{
 const {data}=authoredExecutionData();data.operations.shared_tools[0]={...data.operations.shared_tools[0],name:'새 카탈로그 도구',version:9,input_ui:{kinds:{label:'새 질문'}},output_ui:{fields:[{path:'private',role:'title'}]}};
 const rendered=authoredScreen(data),out=rendered.body;
 assert.match(out,/<div class="ew-run-job ew-run-job-authored" role="listitem"><section class="ew-vd-entry ew-center-task-row ew-authored-stage-card" data-key="stage-job-j" data-stage-job="j"/);assert.doesNotMatch(out,/ew-authored-stage-status|ew-authored-stage-head/);
 for(const text of ['기록 당시 도구','v1','찾을 문서','설계서, 테스트 결과','기록 당시 문서','조회 완료 · 문서 1건 · 1.2초','기록 당시 확인 기준'])assert.ok(out.includes(text),text);
 assert.match(out,/data-action="stage_verdict"/);assert.match(out,/data-authored-result/);assert.match(out,/href="https:\/\/example.test\/doc"/);
 assert.doesNotMatch(out,/새 카탈로그|새 질문|숨기기로 정한 값|data-item-confirm|data-list-include|data-action="execute_scope"/);
 const menu=authoredScreen(data,{stage_verdict_job:'j'}).menu;assert.match(menu,/data-action="stage_decide"/);
 // 2026-12-01: the stage's own run (모두 실행 in the run place of its row since mock 24 revision 4, 2026-12-06; 지금 실행
 // before) is for two or more jobs that have not run. This card ran, so
 // other jobs beside it bring the stage's run only when two of them can still be run.
 const mixed=structuredClone(data);mixed.run.definition.nodes.h={id:'h',type:'j',parent:'t',mode:'human',name:'다른 확인'};mixed.run.definition.nodes.t.children.push('h');assert.doesNotMatch(authoredScreen(mixed).body,/data-action="execute_scope"/);
 for(const id of ['x','y']){mixed.run.definition.nodes[id]={id,type:'j',parent:'t',mode:'tool',name:'다른 조회 '+id,human_confirmation:false,result_block:'values',tool_reference:{tool_id:'native',function:'read'}};mixed.run.definition.nodes.t.children.push(id);mixed.run.jobs[id]={status:'ready',can_execute:true};}
 const both=authoredScreen(mixed).body;assert.match(both,/<span class="ew-run-act" data-slot="run"><button type="button" class="ew-vd-run" data-action="execute_scope" data-node-id="t" data-mutation aria-label="문서 점검 단계의 도구 작업 모두 실행">/);assert.match(both,/data-authored-stage/);
});
test('authored result fields reject unsafe URLs and unavailable snapshots without latest metadata fallback',()=>{
 for(const url of ['javascript:alert(1)','data:text/html,bad','https://name:password@example.test/doc','//example.test/doc','https://example.test\\bad','https://example.test/a b']){const {attempt}=authoredExecutionData();attempt.result.items[0].row.url=url;const out=html('workAuthoredResultHTML(attempt)',{attempt});assert.doesNotMatch(out,/<a /);}
 const {attempt}=authoredExecutionData();attempt.result.items[0].row.document.title='<script>unsafe</script>';assert.match(html('workAuthoredResultHTML(attempt)',{attempt}),/&lt;script&gt;/);
 delete attempt.snapshot.shared_tool;const out=html('workResultHTML({result_block:"human_confirm"},{result:attempt.result},{attempt})',{attempt});assert.match(out,/실행 당시 결과 표시 정보를 확인할 수 없습니다/);assert.doesNotMatch(out,/기록 당시 문서|unsafe/);
});
test('authored empty failure partial and redacted results stay distinct and never reuse prior rows',()=>{
 const {attempt}=authoredExecutionData();attempt.result.items=[];const empty=html('workAuthoredResultHTML(attempt)',{attempt});assert.match(empty,/문서 0건/);assert.match(empty,/찾은 문서가 없습니다/);
 for(const status of ['failed','unknown','running']){const {attempt}=authoredExecutionData();attempt.status=status;const out=html('workAuthoredResultHTML(attempt)',{attempt});assert.doesNotMatch(out,/기록 당시 문서|조회 완료 ·/);}
 const partial=authoredExecutionData();partial.attempt.status='partial';partial.attempt.result.completeness='partial';partial.data.run.jobs.j.status='partial';assert.match(html('workAuthoredResultHTML(attempt)',partial),/부분 결과/);const partialUI=authoredScreen(partial.data,{stage_verdict_job:'j'});assert.match(partialUI.body,/data-action="stage_verdict"/);assert.match(partialUI.menu,/data-action="stage_decide"/);
 const redacted=authoredExecutionData();redacted.attempt.evidence_access='requires_current_source_access';const masked=authoredScreen(redacted.data,{stage_verdict_job:'j'});assert.doesNotMatch(masked.body,/기록 당시 문서|설계서, 테스트 결과|data-action="stage_verdict"/);assert.match(masked.body,/근거를 다시 확인/);assert.equal(masked.menu,'');
});
test('authored dispatch rejection renders blocked notice rather than successful empty results',()=>{
 const {data,attempt}=authoredExecutionData();attempt.status='blocked';attempt.result={error:{code:'shared_tool_disabled'}};data.run.jobs.j.status='blocked';data.run.jobs.j.result=attempt.result;
 const out=authoredScreen(data).body;assert.match(out,/조회 실행이 차단되었습니다/);assert.doesNotMatch(out,/조회 완료|문서 0건|찾은 문서가 없습니다|기록 당시 문서|data-action="stage_verdict"/);
 attempt.status='succeeded';attempt.result.status='blocked';assert.match(html('workAuthoredResultHTML(attempt)',{attempt}),/조회 실행이 차단되었습니다/);
});
test('authored stage before execution and saved historical verdict preserve correct controls and evidence',()=>{
 const {data,attempt}=authoredExecutionData(),unstarted=structuredClone(data);delete unstarted.run;
 const before=authoredScreen(unstarted).body;assert.match(before,/<button type="button" class="ew-authored-run" data-action="stage_start" data-job-id="j">지금 실행<\/button>/);assert.match(before,/<\/section><\/div><aside class="ew-authored-start-note"><strong>먼저 문서를 조회합니다<\/strong>/);assert.doesNotMatch(before,/data-action="stage_verdict"|data-authored-result/);
 // the note belongs to an unfolded stage whose jobs are all cards; the procedure's 시작 is there as on every procedure
 assert.doesNotMatch(html('workRunTreeHTML(data,{stage_open:[]}).body',{data:unstarted}),/먼저 문서를 조회합니다|data-action="stage_start"/);assert.match(before,/data-action="overview_start"/);
 data.run.jobs.j.status='completed';data.run.jobs.j.decisions.job={item_id:'job',attempt_id:'a1',verdict:'completed',actor_id:'actor',created_at:'2026-11-05T13:12:00Z',note:'실제 문서를 확인했습니다.'};
 const current=authoredScreen(data).body;assert.match(current,/확인 담당자/);assert.match(current,/실제 문서를 확인했습니다/);assert.match(current,/실행 근거/);assert.doesNotMatch(current,/data-action="stage_verdict"/);assert.match(current,/<p class="ew-authored-run-caption">저장됨 · 판정과 실행 근거를 함께 확인할 수 있습니다\.<\/p>/);
 const next=structuredClone(attempt);next.id='a2';next.number=2;next.snapshot.shared_tool.version=2;next.snapshot.shared_tool.input_ui.kinds.label='새 입력';next.result.items[0].row.document.title='새 실행 문서';data.run.attempts.push(next);data.run.jobs.j.current_attempt=data.run.jobs.j.attempt_id='a2';data.run.jobs.j.status='awaiting_confirmation';data.run.jobs.j.decision_history=[data.run.jobs.j.decisions.job];data.run.jobs.j.decisions={};
 const old=authoredScreen(data,{stage_attempts:{j:'a1'}}).body;assert.match(old,/이전 실행의 입력·결과·판정/);assert.match(old,/기록 당시 문서/);assert.match(old,/실제 문서를 확인했습니다/);assert.doesNotMatch(old,/새 입력|새 실행 문서|data-action="stage_verdict"/);
});
test('all eight result blocks render from the same job definition contract',()=>{for(const block of ['values','schedule','checklist','list_confirm','item_verdict','ai_review','human_confirm','change_request'])assert.match(html('workResultHTML(job)',{job:{result_block:block}}),new RegExp('data-result-block="'+block+'"'));});
test('untrusted job output and names are escaped and unsafe links omitted',()=>{const out=html('workResultHTML(job,saved)',{job:{result_block:'item_verdict'},saved:{result:{items:[{id:'a',name:'<script>bad</script>',url:'javascript:alert(1)',ai_suggestion:'<img onerror=x>'}]}}});assert.match(out,/&lt;script&gt;/);assert.doesNotMatch(out,/<script|<img onerror|javascript:/);});
test('per-item AI proposal is visibly unconfirmed and requires human verdict',()=>{const out=html('workResultHTML(job,saved)',{job:{result_block:'item_verdict'},saved:{result:{items:[{id:'a',ai_suggestion:'적합'}]}}});assert.match(out,/사람 미확정/);assert.match(out,/data-item-verdict/);assert.match(out,/판정 선택/);});
test('read-only historical result blocks never permit input decisions',()=>{const out=html('workResultHTML(job,saved,{readOnly:true})',{job:{result_block:'list_confirm'},saved:{result:{items:[{id:'a'}]}}});assert.match(out,/data-item-confirm[^>]* disabled/);});
test('evidence presence does not claim attachment content adequacy',()=>{const out=html('workResultHTML(job,saved)',{job:{result_block:'item_verdict'},saved:{result:{items:[{id:'a',evidence:[{status:'completed',name:'설계서',content_reviewed:false}]}]}}});assert.match(out,/내용 적정성 미검토/);});
test('request timeline preserves EES report and independent effect confirmation',()=>{const out=html('workRequestHTML(request)',{request:{state:'unknown',events:[{state:'requested',at:'time'}]}});assert.match(out,/완료 보고/);assert.match(out,/효과 확인/);assert.match(out,/자동으로 다시 요청하지 않습니다/);assert.match(out,/data-actor="EES Work">EES Workflow<\/span>/);assert.match(out,/data-actor="EES"/);
 const request={execution_actor:'EES Work',state:'unknown',events:[{state:'reported_complete',actor:'EES Work',at:'time'}]},before=JSON.stringify(request),direct=html('workRequestHTML(request)',{request});
 assert.match(direct,/실행 주체 EES Workflow/);assert.match(direct,/EES Workflow 완료 보고/);assert.doesNotMatch(direct,/>EES Work<\/span>/);assert.equal(JSON.stringify(request),before);
});
test('history uses immutable attempt inputs and result rather than current edited values',()=>{const out=html('workHistoryHTML(run)',{run:{version:1,inputs:{secret:'current-input'},attempts:[{id:'one',job_id:'j',number:1,status:'failed',inputs:{a:'historical'},result:{text:'old-result'}}]}});assert.match(out,/historical/);assert.match(out,/old-result/);assert.doesNotMatch(out,/current-input/);});
test('missing history is explicitly unexecuted and never a success fixture',()=>{assert.match(html('workHistoryHTML({attempts:[]})'),/미수행을 성공으로 표시하지 않습니다/);});
for(const retiredTab of ['my_work','workspace_admin'])test(`retired saved ${retiredTab} opens scope overview without selecting or mutating an old run`,async()=>{
 const h=controller();h.api.setRestored(false);
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a'},systems:['EMS'],workflows:[],runs:[],ui_state:{revision:7,state:{selection:{mode:retiredTab==='workspace_admin'?'author':'work',tab:retiredTab,system_id:'EMS',factory_id:'factory-a',workflow_id:'old-work',run_id:'old-run',job_id:'old-job',stage_id:'old-stage',panel_width:620,collapsed:['setup']}}}}:{ok:true});
 await h.api.refresh();const s=h.api.snapshot().selection;
 assert.equal(s.tab,'overview');assert.equal(s.system_id,'EMS');assert.equal(s.factory_id,'factory-a');assert.equal(s.panel_width,620);assert.deepEqual(Array.from(s.collapsed),['setup']);
 for(const key of ['workflow_id','run_id','job_id','stage_id'])assert.equal(s[key],'');
 assert.equal(h.calls.filter(call=>call.body).length,0);
 assert.ok(h.calls.filter(call=>call.url.startsWith('/api/ees-work/workspace?')).every(call=>!call.url.includes('old-run')));
});
test('an explicit history visit wins over a late retired selection restore',async()=>{
 const h=controller(),pending=deferred();h.api.setRestored(false);let reads=0;
 const response={ok:true,capabilities:{actor_id:'a'},systems:['EMS'],workflows:[],runs:[],ui_state:{revision:4,state:{selection:{mode:'work',tab:'my_work',system_id:'EMS',job_id:'old'}}}};
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?(++reads===1?pending.promise:response):{ok:true});
 const first=h.api.refresh();await h.api.handleClick({dataset:{action:'records'}});pending.resolve(response);await first;
 assert.equal(h.api.snapshot().selection.tab,'records');assert.equal(h.api.snapshot().selection.job_id,'');
 assert.equal(h.calls.filter(call=>call.body&&call.body.action!=='save_ui').length,0);
});
test('late workspace reads are discarded after account change',async()=>{const h=controller(),pending=deferred();h.setReply(()=>pending.promise);const waiting=h.api.refresh();h.setAuth('other-token');pending.resolve({ok:true,private:'actor-a'});await waiting;assert.equal(h.renders.length,0);assert.equal(h.api.snapshot().state,null);});
test('late workspace reads are discarded after selected job changes',async()=>{const h=controller(),pending=deferred();h.setReply(()=>pending.promise);const waiting=h.api.refresh();h.api.setSelection({job_id:'other'});pending.resolve({ok:true,private:'old-job'});await waiting;assert.equal(h.renders.length,0);});
test('lookup failure clears stale private evidence and keeps an explicit read error',async()=>{const h=controller();h.api.setState({run:{private:'old'}});h.setReply(()=>({ok:false,error:{message:'access denied'},httpError:true,status:403}));await h.api.refresh();assert.equal(h.api.snapshot().state,null);assert.match(h.api.snapshot().error,/access denied/);});
test('lost mutation response reuses the exact request receipt and payload',async()=>{const h=controller();let n=0;h.setReply(()=>{if(!n++)throw new Error('connection lost');return {ok:true};});const body={action:'save_inputs',run_id:'r',expected_revision:4,inputs:{a:1}};await assert.rejects(h.api.command(body));await h.api.command(body);assert.deepEqual(h.calls[0].body,h.calls[1].body);});
test('definitive rejection retires its receipt instead of replaying invalid intent',async()=>{const h=controller();let n=0;h.setReply(()=>n++?{ok:true}:{ok:false,error:{message:'expired'},httpError:true,status:409});const body={action:'save_inputs',run_id:'r',inputs:{a:1}};await assert.rejects(h.api.command(body));await h.api.command(body);assert.notEqual(h.calls[0].body.request_id,h.calls[1].body.request_id);});
test('operations and workspace receipts are distinct authenticated command paths',async()=>{const h=controller();await h.api.command({action:'save_inputs'});await h.api.operationsCommand({action:'execute_job'});assert.equal(h.calls[0].url,'/api/ees-work/workspace/command');assert.equal(h.calls[1].url,'/api/ees-work/operations');assert.match(h.calls[1].options.headers.Authorization,/Bearer /);});
test('late successful mutation cannot repopulate another account or scope',async()=>{const h=controller(),pending=deferred();h.setReply(()=>pending.promise);const waiting=h.api.command({action:'save_inputs'});h.setAuth('actor-b');pending.resolve({ok:true,run:{private:'a'}});assert.equal(await waiting,null);assert.equal(h.api.snapshot().state,null);});
test('normalization selects the exact current attempt and preserves historical decisions',()=>{const h=controller();const result=h.api.normalized({run:{jobs:{j:{current_attempt:'old',result_revision:1,decisions:[{item_id:'one',attempt_id:'old',result_revision:1},{item_id:'two',attempt_id:'new',result_revision:2}]}},attempts:[{id:'old',job_id:'j',result:{name:'selected'}},{id:'new',job_id:'j',result:{name:'unrelated'}}]}});assert.equal(result.run.jobs.j.result.name,'selected');assert.equal(result.run.jobs.j.decision_history.length,2);assert.equal(result.run.jobs.j.decisions.two,undefined);});
test('redacted evidence stays null instead of substituting another readable attempt',()=>{const h=controller();const result=h.api.normalized({run:{jobs:{j:{current_attempt:'redacted',result_revision:2}},attempts:[{id:'previous',job_id:'j',result:{private:'old'}},{id:'redacted',job_id:'j',result:null,evidence_access:'requires_current_source_access'}]}});assert.equal(result.run.jobs.j.result,null);});
test('Native model list keeps actual allowed identities and excludes direct embedding routes',async()=>{const h=controller();h.setReply(()=>({data:[{id:'allowed',name:'Native name'},{id:'direct',direct:true},{id:'embedding',type:'embedding'}]}));const list=await h.api.models();assert.equal(list.length,1);assert.equal(list[0].name,'Native name');assert.equal(h.context.document.body.dataset.eesModelCount,'1');});
test('AI reference never contains Native authorization tokens or confirmation intents',()=>{const h=controller();h.api.setSelection({workflow_id:'workflow',run_id:'run',job_id:'job'});h.api.setState({capabilities:{actor_id:'a'},workflow:{id:'workflow',revision:7},run:{id:'run',workflow_id:'workflow',revision:9,version:3,authorization:'Bearer actor-a-token',intent_token:'private-intent'}});const reference=h.api.reference(),serialized=JSON.stringify(reference);assert.equal(reference.kind,'workspace');assert.equal(reference.revision,9);assert.doesNotMatch(serialized,/actor-a-token|Bearer|intent_token|private-intent/);assert.match(serialized,/workflow/);});

test('late confirmation is rejected after account or selected work context changes',async()=>{for(const change of ['account','job']){const h=controller(),pending=deferred();h.setDialog(()=>pending.promise);const waiting=h.api.confirmDialog({title:'확인'});if(change==='account')h.setAuth('other');else h.api.setSelection({job_id:'other'});pending.resolve(true);assert.equal(await waiting,false);assert.equal(h.calls.length,0);}});

test('first workspace read refetches after default system selection before accepting operations',async()=>{const h=controller();h.api.setRestored(false);h.setReply(call=>call.url.startsWith('/api/ees-work/operations')?{ok:true,models:[]}:{ok:true,capabilities:{actor_id:'a'},systems:['EMS'],workflows:[],runs:[],ui_state:{revision:0,state:{}}});const state=await h.api.refresh();assert.ok(state);assert.equal(h.api.snapshot().selection.system_id,'EMS');assert.equal(h.calls.filter(call=>call.url.startsWith('/api/ees-work/workspace?')).length,2);assert.equal(h.renders.length,1);});


test('allowed model count survives a work selection change but not account change',async()=>{for(const kind of ['work','account']){const h=controller(),pending=deferred();h.setReply(()=>pending.promise);const waiting=h.api.models();if(kind==='work')h.api.setSelection({system_id:'EMS'});else h.setAuth('new-account');pending.resolve({data:[{id:'one'}]});const result=await waiting;assert.equal(result.length,kind==='work'?1:0);assert.equal(h.context.document.body.dataset.eesModelCount,kind==='work'?'1':undefined);}});
test('read-only tab changes retain polling rather than stopping current execution observation',async()=>{const h=controller();await h.api.select({tab:'history'},{fetch:false});assert.equal(h.timers.size,2);assert.equal(h.calls.length,0);});
test('returning from a Native workspace page starts a fresh workspace read',async()=>{const h=controller();h.api.sync();await new Promise(resolve=>setImmediate(resolve));h.context.location.pathname='/workspace/models';h.context.document.querySelector=()=>null;h.api.sync();h.context.location.pathname='/';h.context.document.querySelector=()=>({});h.api.sync();await new Promise(resolve=>setImmediate(resolve));assert.equal(h.calls.filter(call=>call.url.startsWith('/api/ees-work/workspace?')).length,3);});
function optionHarness(){const h=controller();h.api.setSelection({workflow_id:'w',run_id:'r',job_id:'j',tab:'current'});h.api.setState({run:{id:'r',revision:2,definition:{nodes:{j:{id:'j',inputs:[{id:'project',type:'text'},{id:'cr',type:'single',options_source:'tool',options:['forbidden-static']}]}}},jobs:{j:{effective_inputs:{project:'old'}}}},settings:{values:{},revision:0}});let inputs={project:'old'};h.view.readInputs=()=>({inputs});return {...h,setInputs:values=>{inputs=values;}};}
test('dynamic options use authenticated current-job inputs and never send an execution command',async()=>{const h=optionHarness();h.setInputs({project:'new',unrelated:'do-not-send'});h.setReply(()=>({ok:true,options:[{id:'CR-1',name:'현재 CR'}],source:{kind:'tool'},context:{revision:2}}));await h.api.loadOptions();assert.equal(h.calls[0].url,'/api/ees-work/workspace/options');assert.deepEqual(h.calls[0].body.inputs,{project:'new'});assert.equal(h.calls[0].body.action,undefined);assert.match(h.calls[0].options.headers.Authorization,/Bearer/);assert.equal(h.api.snapshot().state.input_options.cr.status,'ready');});
test('closing a panel during option lookup preserves the result and reference on reopening',async()=>{
 for(const failed of [false,true]){
  const h=optionHarness(),pending=deferred(),focus=[];
  h.context.window.__eesSourceShellV1.focusPanel=open=>focus.push(open);
  h.api.setSelection({chat_reference:{kind:'workspace',reference_kind:'historical',workflow_id:'w',run_id:'r',job_id:'j',attempt_id:'kept-attempt',version:2}});
  h.setInputs({project:'typed project'});h.setReply(()=>pending.promise);
  const reference=JSON.stringify(h.api.reference()),context=h.api.context(),selection=JSON.stringify(h.api.snapshot().selection);
  assert.equal(h.api.reference().kind,'workspace');assert.equal(h.api.reference().attempt_id,'kept-attempt');
  const waiting=h.api.loadOptions();
  assert.equal(h.calls.length,1);assert.equal(h.api.snapshot().state.input_options.cr.status,'loading');
  await h.api.handleClick({dataset:{action:'close_panel'}});
  assert.equal(h.api.snapshot().selection.panel_open,false);
  assert.equal(h.api.context(),context);assert.equal(JSON.stringify(h.api.reference()),reference);
  await h.api.loadOptions();assert.equal(h.calls.length,1,'Hidden panels do not start more option requests');
  pending.resolve(failed?{ok:false,httpError:true,status:403,error:{message:'source access denied'}}:{ok:true,options:[{id:'CR-1',name:'현재 CR'}],source:{kind:'tool'},context:{revision:2}});
  await waiting;
  const lookup=h.api.snapshot().state.input_options.cr;
  assert.equal(lookup.status,failed?'failed':'ready','A hidden panel must settle an already requested lookup');
  if(failed)assert.match(lookup.error,/source access denied/);else assert.equal(lookup.options[0].id,'CR-1');
  await h.api.handleClick({dataset:{action:'open_panel'}});
  await h.api.loadOptions();
  assert.equal(h.api.snapshot().state.input_options.cr,lookup);
  assert.equal(h.calls.length,1,'Reopening reuses the settled lookup without duplicate reads or work commands');
  assert.equal(h.api.context(),context);assert.equal(JSON.stringify(h.api.reference()),reference);
  assert.equal(JSON.stringify(h.api.snapshot().selection),selection);
  assert.deepEqual(h.view.readInputs().inputs,{project:'typed project'});assert.deepEqual(focus,[false,true]);
 }
});
test('closing conversation leaves pending central work lookup, reference and unsaved input intact',async()=>{
 const h=optionHarness(),pending=deferred();
 h.api.setSelection({chat_reference:{kind:'workspace',workflow_id:'w',run_id:'r',job_id:'j'}});
 h.setInputs({project:'typed project'});h.setReply(call=>call.url.endsWith('/workspace/options')?pending.promise:{ok:true,revision:2});
 const reference=JSON.stringify(h.api.reference()),context=h.api.context(),waiting=h.api.loadOptions();
 const reads=()=>h.calls.filter(call=>call.url.endsWith('/workspace/options'));
 await h.api.sourceAction({action:'chat_open',open:'false'});
 assert.equal(h.api.snapshot().selection.chat_open,false);
 assert.equal(h.api.context(),context);assert.equal(JSON.stringify(h.api.reference()),reference);
 pending.resolve({ok:true,options:[{id:'CR-1',name:'현재 CR'}],source:{kind:'tool'},context:{revision:2}});
 await waiting;assert.equal(h.api.snapshot().state.input_options.cr.status,'ready');
 await h.api.sourceAction({action:'chat_open',open:'true'});
 assert.equal(h.api.snapshot().selection.chat_open,true);
 await h.api.loadOptions();assert.equal(reads().length,1);
 assert.equal(h.api.context(),context);assert.equal(JSON.stringify(h.api.reference()),reference);
 assert.deepEqual(h.view.readInputs().inputs,{project:'typed project'});
});

test('late option results cannot replace a changed input dependency or another job',async()=>{for(const change of ['input','job','account']){const h=optionHarness(),pending=deferred();h.setReply(()=>pending.promise);const waiting=h.api.loadOptions();if(change==='input')h.setInputs({project:'changed'});else if(change==='job')h.api.setSelection({job_id:'other'});else h.setAuth('other');pending.resolve({ok:true,options:[{id:'stale'}]});await waiting;assert.equal(h.api.snapshot().state.input_options.cr.status,'loading');assert.equal(h.api.snapshot().state.input_options.cr.options.length,0);}});
test('dynamic option failure disables selection without falling back to manual examples',async()=>{const h=optionHarness();h.setReply(()=>({ok:false,httpError:true,status:403,error:{message:'source access denied'}}));await h.api.loadOptions();const lookup=h.api.snapshot().state.input_options.cr;const out=html('workInputHTML(field,undefined,{lookup})',{field:{id:'cr',type:'single',options_source:'tool',options:['forbidden-static']},lookup});assert.match(out,/<select[^>]* disabled/);assert.match(out,/source access denied/);assert.doesNotMatch(out,/forbidden-static/);});
test('removed dynamic selection stays explicit and no returned option is automatically chosen',()=>{const out=html('workInputHTML(field,"removed",{lookup})',{field:{id:'cr',type:'single',options_source:'common'},lookup:{status:'ready',options:[{id:'allowed',name:'현재 값'}],source:{kind:'common'}}});assert.match(out,/이전 선택 · 현재 목록 확인 필요/);assert.match(out,/removed[^>]* selected/);assert.doesNotMatch(out,/allowed[^>]* selected/);});


test('held Enter or Space cannot repeat a mutation while its ordinary first click still runs',async()=>{const h=controller();let prevented=0,stopped=0;const target={dataset:{action:'execute'},closest:selector=>selector==='[data-mutation]'||selector==='[data-ees-work]'||selector==='button[data-action]'?target:null};for(const key of ['Enter',' '])h.api.handleEvent({type:'keydown',key,repeat:true,target,preventDefault:()=>prevented++,stopImmediatePropagation:()=>stopped++});assert.equal(prevented,2);assert.equal(stopped,2);assert.equal(h.calls.length,0);h.api.setState({run:{revision:2}});h.api.setSelection({run_id:'r',job_id:'j'});h.api.handleEvent({type:'click',target,preventDefault:()=>{}});await new Promise(resolve=>setImmediate(resolve));assert.equal(h.calls.filter(call=>call.body?.action==='execute_job').length,1);});
test('scope execution uses the selected P or T and refuses unsaved run drafts',async()=>{const h=controller();h.api.setState({run:{revision:4}});h.api.setSelection({run_id:'r'});h.view.hasPendingInputs=()=>true;await h.api.handleClick({dataset:{action:'execute_scope',nodeId:'t1'}});assert.equal(h.calls.length,0);h.view.hasPendingInputs=()=>false;await h.api.handleClick({dataset:{action:'execute_scope',nodeId:'t1'}});assert.equal(h.calls[0].url,'/api/ees-work/operations');assert.equal(h.calls[0].body.node_id,'t1');assert.equal(h.calls[0].body.expected_revision,4);});


test('retired factory access actions do not navigate, open forms or write data',async()=>{
 const h=controller();h.api.setState({capabilities:{is_admin:true}});const before=JSON.stringify(h.api.snapshot().selection);
 for(const action of ['workspace_admin','admin_factory','admin_access']){await h.api.handleClick({dataset:{action}});await h.api.sourceAction({action});}
 assert.equal(JSON.stringify(h.api.snapshot().selection),before);assert.equal(h.calls.length,0);
});
test('Work tool settings refuses nonadmin identity before any request or dialog',async()=>{const h=controller();h.api.setState({capabilities:{is_admin:false}});await assert.rejects(h.api.setupWorkTool(),/관리자/);assert.equal(h.calls.length,0);});
test('text export formats only fetched run history and retains redacted-source notice',()=>{const out=html('workExportText(document)',{document:{exported_at:'now',ui_state:{secret:'never-export'},run:{id:'r',version:1,status:'open',attempts:[{job_id:'j',number:1,status:'failed',inputs:{v:'historic'},result:null,evidence_access:'requires_current_source_access'}],jobs:{j:{decisions:[{item_id:'job',result_revision:1,verdict:'unknown',actor_id:'a'}]}}}}});assert.match(out,/historic/);assert.match(out,/원본 접근 권한 확인 필요/);assert.match(out,/unknown/);assert.doesNotMatch(out,/never-export/);});
test('legacy records have readonly navigation and escaped values with no execution controls',()=>{assert.equal(html('workLegacyHTML(legacy)',{legacy:{read_only:true,records:[]}}),'');const out=html('workLegacyHTML(legacy)',{legacy:{read_only:true,records:[{id:'old',process_name:'<script>name</script>',simulation:true,status:'failed'}]}});assert.match(out,/사용 중지/);assert.match(out,/시뮬레이션/);assert.match(out,/open_legacy/);assert.doesNotMatch(out,/<script|data-action="execute|data-action="confirm/);});
test('authenticated source navigation preserves private drafts and resets only for account change',async()=>{const h=controller();let reset=0,suspend=0;h.view.reset=()=>reset++;h.view.suspend=()=>suspend++;h.api.sync();await new Promise(resolve=>setImmediate(resolve));const before=suspend,selection=JSON.parse(JSON.stringify(h.api.snapshot().selection));h.context.location.pathname='/workspace/skills';h.context.document.querySelector=()=>null;h.api.sync();assert.equal(suspend-before,0);assert.equal(reset,0);assert.deepEqual(JSON.parse(JSON.stringify(h.api.snapshot().selection)),selection);h.setAuth('other-account');h.api.sync();assert.equal(reset,1);});


test('AI item badge disappears only when a saved decision for that item is present',()=>{const job={result_block:'item_verdict'},saved={result:{items:[{id:'a',ai_suggestion:'적합'},{id:'b',ai_suggestion:'미흡'}]},decisions:{a:{verdict:'completed'}}};const out=html('workResultHTML(job,saved)',{job,saved});assert.equal((out.match(/AI 제안 ·/g) || []).length,1);assert.match(out,/미흡 · 사람 미확정/);});
test('date-only and timezone-qualified saved inputs preserve their exact stored value',()=>{assert.match(html('workInputHTML({id:"day",type:"datetime"},"2026-10-02")'),/type="date"[^>]*value="2026-10-02"/);assert.match(html('workInputHTML({id:"time",type:"datetime"},"2026-10-02T09:00:00+09:00")'),/type="text"[^>]*value="2026-10-02T09:00:00\+09:00"/);});


test('first Native chat proposal accepts only the creation-bound old context without a DB write',()=>{const h=controller();h.api.setSelection({mode:'author',workflow_id:'w'});h.api.setState({workflow:{revision:2}});h.designer.readDraft=()=>({revision:2,definition:{id:'w',name:'draft'}});const source=h.api.context(),creation=h.api.beginChatCreation();h.api.finishChatCreation(creation,'native-new');h.context.location.pathname='/c/native-new';const result=h.api.acceptNativeProposal('native-new',{context_id:source});assert.equal(result.ok,true);assert.equal(h.calls.length,0);});
test('first-chat context alias rejects another chat account changed version draft or scope',()=>{for(const change of ['chat','account','version','draft','scope']){const h=controller();let name='draft';h.api.setSelection({mode:'author',workflow_id:'w'});h.api.setState({workflow:{revision:2}});h.designer.readDraft=()=>({revision:2,definition:{id:'w',name}});const source=h.api.context(),creation=h.api.beginChatCreation();h.api.finishChatCreation(creation,'native-new');h.context.location.pathname='/c/native-new';if(change==='chat')h.context.location.pathname='/c/unrelated';if(change==='account')h.setAuth('other');if(change==='version')h.api.setState({workflow:{revision:3}});if(change==='draft')name='changed';if(change==='scope')h.api.setSelection({factory_id:'other'});assert.equal(h.api.acceptNativeProposal(h.context.location.pathname.slice(3),{context_id:source}).ok,false);assert.equal(h.calls.length,0);}});
test('unmatched Native creation finish cannot bless an arbitrary old chat context',()=>{const h=controller();h.api.setSelection({workflow_id:'w'});const source=h.api.context();h.api.finishChatCreation('not-issued','native-new');h.context.location.pathname='/c/native-new';assert.equal(h.api.acceptNativeProposal('native-new',{context_id:source}).ok,false);assert.equal(h.api.beginChatCreation(),'');});


test('start-run mutation uses workflow revision rather than absent run revision',async()=>{const h=controller();h.api.setState({workflow:{revision:7}});await h.api.command({action:'start_run',workflow_id:'w',version:1});assert.equal(h.calls[0].body.expected_revision,7);});
test('start dialog retains its captured workflow revision across a concurrent refresh',async()=>{
 for(const mode of ['on_demand','periodic']){
  const h=controller(),pending=deferred(),dialogs=[],form={querySelectorAll:()=>[]};
  const published={mode,execution_scope:'system',nodes:{p:{id:'p',type:'p',children:['t'],inputs:[{id:'note',name:'시작 메모',type:'text',scope:'run'}]},t:{id:'t',type:'t',parent:'p',name:'검토',children:['j']},j:{id:'j',type:'j',parent:'t',name:'확인',mode:'human'}}};
  const element={addEventListener(){},querySelector:selector=>selector==='#ees-work-start'?form:selector==='#ees-start-version'?{value:'1'}:null,querySelectorAll:()=>[]};
  h.context.document.querySelector=selector=>selector==='#ees-work-dialog'?element:null;
  h.api.setState({workflow:{id:'w',revision:6,published_version:1,published,versions:[{version:1,definition:published}]}});
  h.api.setSelection({mode:'work',workflow_id:'w',stage_id:'t',tab:'overview'});
  h.setDialog(options=>{dialogs.push(options);return pending.promise;});
  // 2026-12-01 (mock 24 revision 2): 시작 of the procedure is the start; a stage has none of its own.
  await h.api.handleClick({dataset:{action:'stage_start',nodeId:'t'}});assert.equal(dialogs.length,0);
  const waiting=h.api.handleClick({dataset:{action:'overview_start'}});
  assert.equal(dialogs.length,1);assert.equal(dialogs[0].confirmLabel,'시작');
  // 2026-11-02: every start, including a version saved as periodic, uses the start-input form.
  // 2026-11-18: the form opens only when the procedure asks something at the start.
  assert.match(dialogs[0].html,/id="ees-work-start"/);assert.doesNotMatch(dialogs[0].html,/id="ees-start-version"/);
  assert.equal(h.calls.length,0,'Opening the start dialog must not create or execute a run');
  h.api.setState({workflow:{id:'w',revision:7,published_version:2,published,versions:[{version:2,definition:published}]}});
  h.setReply(()=>({ok:false,httpError:true,status:409,error:{message:'revision conflict'}}));
  pending.resolve(true);await waiting;
  const commands=h.calls.filter(call=>call.body?.action==='start_run');
  assert.equal(commands.length,1);assert.equal(commands[0].body.expected_revision,6);assert.equal(commands[0].body.version,1);
  assert.match(h.api.snapshot().error,/revision conflict/);assert.equal(h.api.snapshot().state.workflow.revision,7);
  assert.equal(h.calls.some(call=>['execute_job','execute_scope'].includes(call.body?.action)),false);
 }
});
test('successful read polling preserves command rejection until successful command or explicit context change',async()=>{const h=controller();h.api.setState({workflow:{revision:3}});h.setReply(call=>call.options.method==='POST'?{ok:false,httpError:true,status:409,error:{message:'revision conflict'}}:{ok:true,systems:[],workflows:[],runs:[],ui_state:{revision:0,state:{}}});await assert.rejects(h.api.command({action:'start_run'}));await h.api.refresh();assert.match(h.api.snapshot().error,/revision conflict/);h.setReply(()=>({ok:true}));await h.api.command({action:'save_inputs'});assert.equal(h.api.snapshot().error,'');});


test('first-chat alias is retired when navigating through another conversation',async()=>{const h=controller();h.api.setSelection({mode:'author',workflow_id:'w'});h.api.setState({workflow:{revision:2}});h.designer.readDraft=()=>({revision:2,definition:{id:'w'}});const source=h.api.context(),creation=h.api.beginChatCreation();h.api.finishChatCreation(creation,'first');h.context.location.pathname='/c/other';h.api.sync();await new Promise(resolve=>setImmediate(resolve));h.api.setState({workflow:{revision:2}});h.context.location.pathname='/c/first';assert.equal(h.api.acceptNativeProposal('first',{context_id:source}).ok,false);});


test('saving one factory setting never promotes unchanged inherited values to overrides',()=>{const settings={values:{own:0,inherited:'base',untouched:'default'},overrides:{own:0}},fields=[{id:'own',scope:'workflow'},{id:'inherited',scope:'workflow'},{id:'untouched',scope:'factory'}];const result=html('workSettingsOverrides(settings,draft,fields)',{settings,draft:{own:0,inherited:'edited',untouched:'default'},fields});assert.deepEqual(JSON.parse(JSON.stringify(result)),{own:0,inherited:'edited'});assert.deepEqual(JSON.parse(JSON.stringify(html('workSettingsOverrides(settings,settings.values,fields)',{settings,fields}))),{own:0});});
test('run settings target the run factory while viewing all factories and retain raw overrides',()=>{const h=controller();h.api.setSelection({factory_id:''});const result=h.api.normalized({workflow:{settings:[{factory_id:'',values:{shared:'base'},revision:1},{factory_id:'actual-run-factory',values:{specific:false},revision:3}]},run:{factory_id:'actual-run-factory',jobs:{},attempts:[]}});assert.equal(result.settings.factory_id,'actual-run-factory');assert.equal(result.settings.revision,3);assert.deepEqual(JSON.parse(JSON.stringify(result.settings.overrides)),{specific:false});assert.equal(result.settings.values.shared,'base');});
test('existing empty text and empty list stay distinct from never-assigned optional values',()=>{const fields=[{name:'text',value:'',dataset:{inputType:'text',valuePresent:'true'}},{name:'list',value:'',dataset:{inputType:'list',valuePresent:'true'}},{name:'unset',value:'',dataset:{inputType:'text',valuePresent:'false'}}];const result=html('workReadInputs(form)',{form:{querySelectorAll:()=>fields}});assert.equal(result.text,'');assert.equal(result.list.length,0);assert.equal(result.unset,undefined);});


test('readonly Work tool setup needs Native admin and cancelling preview never writes assets',async()=>{const h=controller();h.api.setState({capabilities:{is_admin:false}});await assert.rejects(h.api.setupWorkTool(),/관리자/);assert.equal(h.calls.length,0);h.api.setState({capabilities:{is_admin:true},people:[],native_groups:[]});h.context.document.querySelector=()=>({addEventListener(){}});h.setReply(()=>({state:'missing',id:'ees_workflow',source_sha256:'actual-source',expected_token:'preview-hash',functions:['list','propose']}));h.setDialog(()=>Promise.resolve(false));await h.api.setupWorkTool();assert.equal(h.calls.length,1);assert.equal(h.calls[0].url,'/api/v1/ees/assets/work-tool/status');assert.equal(h.calls[0].options.method,'GET');});
test('explicit Work tool confirmation sends preview token source hash and no public grants',async()=>{const h=controller();h.api.setState({capabilities:{is_admin:true},people:[],native_groups:[]});h.context.document.querySelector=()=>({addEventListener(){}});h.setReply(call=>call.url.endsWith('/status')?{state:'missing',id:'ees_workflow',source_sha256:'source-hash',expected_token:'preview-token',functions:['propose']}:call.url.endsWith('/setup')?{ok:true,changed:true}:{ok:true,systems:[],workflows:[],runs:[],ui_state:{revision:0,state:{}}});h.setDialog(()=>Promise.resolve(true));await h.api.setupWorkTool();const post=h.calls.find(call=>call.url.endsWith('/setup'));assert.equal(post.body.expected_token,'preview-token');assert.equal(post.body.source_sha256,'source-hash');assert.equal(post.body.confirmation,'register_readonly_work_tool');assert.deepEqual(post.body.access_grants,[]);});


function workToolUpdateHarness(overrides={}){
 const h=controller(),dialogs=[],listeners={};
 h.api.setState({capabilities:{is_admin:true,actor_id:'admin'},people:[],native_groups:[]});
 h.context.document.querySelector=()=>({addEventListener:(type,fn)=>{listeners[type]=fn;}});
 const status={state:'update_available',id:'ees_workflow',source_sha256:'program-hash',registered_source_sha256:'previous-hash',expected_token:'review-token',known_source:true,registered_source:{sha256:'previous-hash',date:'2026-10-02',format:'original'},program_source:{sha256:'program-hash',date:'2026-10-13'},...overrides};
 h.setReply(call=>call.url.endsWith('/status')?status:call.url.endsWith('/setup')||call.url.endsWith('/restore')?{ok:true,changed:true}:{ok:true,capabilities:{is_admin:true,actor_id:'admin'},systems:[],workflows:[],runs:[],ui_state:{revision:0,state:{}}});
 h.setDialog(options=>{dialogs.push(options);return Promise.resolve(true);});
 return {...h,status,dialogs,listeners};
}
test('known prior Work source needs explicit dated update confirmation and sends no ACL changes',async()=>{
 const h=workToolUpdateHarness();await h.api.setupWorkTool();
 assert.equal(h.dialogs[0].confirmLabel,'지금 프로그램 원본으로 바꾸기');
 assert.match(h.dialogs[1].html,/2026-10-02.*→.*2026-10-13/);
 for(const text of ['이름·소유자·읽기 권한·설정','코드 원본','비공개 백업'])assert.ok(h.dialogs[1].html.includes(text));
 assert.doesNotMatch(h.dialogs[1].html,/data-work-grant/);
 const posts=h.calls.filter(call=>call.options.method==='POST'&&call.url.includes('/assets/'));
 assert.equal(posts.length,1);assert.equal(posts[0].url,'/api/v1/ees/assets/work-tool/setup');
 assert.deepEqual(posts[0].body,{expected_token:'review-token',source_sha256:'program-hash',confirmation:'update_readonly_work_tool'});
 assert.match(h.dialogs.at(-1).html,/원본으로 바꿨습니다/);
});
test('cancelling either Work update confirmation never writes and changed context cannot approve stale source',async()=>{
 for(const rejectAt of [0,1]){const h=workToolUpdateHarness();let count=0;h.setDialog(()=>Promise.resolve(count++!==rejectAt));await h.api.setupWorkTool();assert.equal(h.calls.length,1);}
 for(const change of ['account','scope']){const h=workToolUpdateHarness(),pending=deferred();let count=0;h.setDialog(()=>count++===0?Promise.resolve(true):pending.promise);const task=h.api.setupWorkTool();await new Promise(resolve=>setImmediate(resolve));if(change==='account')h.setAuth('another-user');else h.api.setSelection({system_id:'APC'});pending.resolve(true);await task;assert.equal(h.calls.length,1);}
});
test('unsupported Work source shows escaped hashes and support mismatch with no write controls',async()=>{
 const h=workToolUpdateHarness({state:'blocked_existing',known_source:false,registered_source:null,registered_source_sha256:'<not-supported>',reason:'unsupported_source_form',backup:{can_restore:true}});
 await h.api.setupWorkTool();assert.equal(h.calls.length,1);assert.equal(h.dialogs.length,1);assert.equal(h.dialogs[0].readOnlyDetail,true);
 assert.match(h.dialogs[0].html,/&lt;not-supported&gt;/);assert.match(h.dialogs[0].html,/program-hash/);assert.match(h.dialogs[0].title,/지원 형태와 다릅니다/);
 assert.doesNotMatch(h.dialogs[0].html,/data-work-tool-restore|data-work-grant|사용자 수정/);assert.equal(h.dialogs[0].confirmLabel,undefined);
});
test('unsupported Work source explains the mismatch and gives an eight-character support hash without exposing the reason code',async()=>{
 const registeredHash='deadc0de'+'0123456789abcdef'.repeat(3)+'01234567';
 const h=workToolUpdateHarness({state:'blocked_existing',known_source:false,registered_source:null,registered_source_sha256:registeredHash,reason:'unsupported_source_form',backup:{can_restore:true}});
 await h.api.setupWorkTool();
 assert.equal(h.dialogs.length,1);const dialog=h.dialogs[0];
 assert.match(dialog.html,/등록된 코드가 알려진 제품 원본과 다릅니다\./);
 assert.ok(dialog.html.includes('이 화면은 코드를 바꾸지 않습니다. 등록 해시 앞 8자리를 개발 담당에게 알려 주세요.'));
 assert.match(dialog.html,/등록 해시 앞 8자리 · <code>deadc0de<\/code>/);
 assert.doesNotMatch(dialog.html,/unsupported_source_form|data-work-tool-restore|data-work-grant|사용자 수정/);
 assert.equal(dialog.readOnlyDetail,true);assert.equal(dialog.confirmLabel,undefined);
 assert.deepEqual(h.calls.map(call=>[call.options.method,call.url]),[['GET','/api/v1/ees/assets/work-tool/status']]);
});
test('ready Work source restores only by separate backup action and explicit confirmation',async()=>{
 const backup={id:'backup-id',sha256:'backup-receipt-hash',created_at:'2026-10-14T01:00:00Z',from_source_sha256:'previous-hash',to_source_sha256:'program-hash',can_restore:true};
 for(const approve of [false,true]){const h=workToolUpdateHarness({state:'ready',backup}),initial=deferred();let count=0;
  h.setDialog(options=>{h.dialogs.push(options);return count++===0?initial.promise:Promise.resolve(approve);});
  const task=h.api.setupWorkTool();await new Promise(resolve=>setImmediate(resolve));assert.equal(h.dialogs[0].readOnlyDetail,true);assert.match(h.dialogs[0].html,/data-work-tool-restore/);
  h.listeners.click({target:{closest:selector=>selector==='[data-work-tool-restore]'?{}:null}});initial.resolve(false);await task;
  assert.match(h.dialogs[1].html,/previous-hash/);assert.match(h.dialogs[1].html,/이름·소유자·읽기 권한·설정/);
  const posts=h.calls.filter(call=>call.options.method==='POST'&&call.url.includes('/assets/'));
  assert.equal(posts.length,approve?1:0);
  if(approve){assert.equal(posts[0].url,'/api/v1/ees/assets/work-tool/restore');assert.deepEqual(posts[0].body,{expected_token:'review-token',source_sha256:'program-hash',confirmation:'restore_previous_work_tool',backup_id:'backup-id',backup_sha256:'backup-receipt-hash'});}
 }
});
test('unrestorable backup never offers restore and concurrent edits do not claim update success',async()=>{
 const blocked=workToolUpdateHarness({state:'ready',backup:{id:'old-backup',can_restore:false}});await blocked.api.setupWorkTool();assert.doesNotMatch(blocked.dialogs[0].html,/data-work-tool-restore/);assert.equal(blocked.calls.length,1);
 for(const code of ['concurrent_edit','work_tool_program_changed']){const h=workToolUpdateHarness();h.setReply(call=>call.url.endsWith('/status')?h.status:{httpError:true,status:409,detail:code});await assert.rejects(h.api.setupWorkTool(),new RegExp(code));assert.equal(h.dialogs.length,2);assert.match(h.api.snapshot().error,new RegExp(code));assert.equal(h.calls.filter(call=>call.options.method==='POST').length,1);}
});

test('input AI proposal preview and apply modify only the private draft until explicit save',()=>{const h=controller(),run={id:'r',workflow_id:'w',revision:2,definition:{nodes:{j:{inputs:[{id:'value',scope:'run',type:'text'}]}}}};h.api.setSelection({run_id:'r',workflow_id:'w',job_id:'j',tab:'current'});h.api.setState({run});h.view.readInputs=()=>({inputs:{old:'keep'},revision:2});let applied;h.view.applyInputValues=values=>{applied=values;};const preview=h.api.previewInputProposal({proposal_kind:'inputs',run_id:'r',workflow_id:'w',job_id:'j',base_revision:2,proposal:{value:'suggested'}});assert.equal(preview.saved,false);assert.equal(preview.executed,false);assert.equal(applied,undefined);h.api.applyInputProposal();assert.equal(applied.value,'suggested');assert.equal(h.calls.length,0);});
test('AI input preview rejects unknown setting fields and stale apply after user typing',()=>{const h=controller(),run={id:'r',workflow_id:'w',revision:2,definition:{nodes:{j:{inputs:[{id:'value',scope:'run'},{id:'system_setting',scope:'workflow'}]}}}};h.api.setSelection({run_id:'r',workflow_id:'w',job_id:'j',tab:'current'});h.api.setState({run});let inputs={value:'before'};h.view.readInputs=()=>({inputs,revision:2});assert.throws(()=>h.api.previewInputProposal({proposal_kind:'inputs',run_id:'r',workflow_id:'w',job_id:'j',base_revision:2,proposal:{system_setting:'forbidden'}}));h.api.previewInputProposal({proposal_kind:'inputs',run_id:'r',workflow_id:'w',job_id:'j',base_revision:2,proposal:{value:'AI'}});inputs={value:'typed-later'};assert.throws(()=>h.api.applyInputProposal(),/바뀌었습니다/);assert.equal(h.calls.length,0);});


test('per-message reference records exact immutable attempt and version without chat body or secrets',()=>{const h=controller();h.api.setSelection({workflow_id:'w',run_id:'r',job_id:'j'});h.api.setState({run:{version:2,revision:9,system_id:'EMS',factory_id:'f',jobs:{j:{current_attempt:'attempt-old',result_revision:3}}}});const ref=h.api.reference();assert.equal(ref.attempt_id,'attempt-old');assert.equal(ref.version,2);assert.equal(ref.result_revision,3);assert.doesNotMatch(JSON.stringify(ref),/token|chat_body|intent/);});
test('historical message chip never substitutes latest evidence for an old or absent attempt',()=>{const run={id:'r',version:1,jobs:{},attempts:[{id:'a1',job_id:'j',number:1,result:{value:'old exact'}},{id:'a2',job_id:'j',number:2,result:{value:'newest unrelated'}}]};const out=html('workHistoricalReferenceHTML(run,reference)',{run,reference:{run_id:'r',job_id:'j',attempt_id:'a1',version:1,result_revision:1}});assert.match(out,/old exact/);assert.doesNotMatch(out,/newest unrelated/);assert.match(html('workHistoricalReferenceHTML(run,{run_id:"r",job_id:"j"})',{run}),/당시 실행 시도 식별자가 기록되지 않았습니다/);assert.doesNotMatch(html('workHistoricalReferenceHTML(run,{run_id:"r",job_id:"j",attempt_id:"missing"})',{run}),/old exact|newest unrelated/);});

test('execution names the sole currently authorized model and preserves explicit multi-model choice',async()=>{
 const cases=[{models:[{id:'sole'}],expected:'sole'},{models:[{id:'first'},{id:'arena-model'}]},{models:[{id:'first'},{id:'arena-model'}],selected:'arena-model',expected:'arena-model'}];
 for(const action of ['execute','execute_scope'])for(const {models,selected,expected} of cases){const h=controller();h.context.document.querySelector=()=>({value:selected});h.api.setState({run:{revision:4},operations:{models}});h.api.setSelection({run_id:'r',job_id:'j'});await h.api.handleClick({dataset:{action,nodeId:'p'}});assert.equal(h.calls[0].body.model_id,expected);}
});
test('single model label is visible while multiple actual models retain the chooser',()=>{const single=html('workExecutionModelHTML(operations)',{operations:{models:[{id:'only',name:'현재 모델'}]}});assert.match(single,/AI 모델 · 현재 모델/);assert.doesNotMatch(single,/<select/);const multi=html('workExecutionModelHTML(operations)',{operations:{models:[{id:'first'},{id:'arena-model'}]}});assert.match(multi,/id="ees-work-execution-model"/);assert.match(multi,/arena-model/);});
test('unavailable dynamic inputs explain why AI omitted them without adding values',()=>{const h=controller(),run={id:'r',workflow_id:'w',revision:2,definition:{nodes:{j:{inputs:[{id:'value',scope:'run',type:'text'},{id:'cr',name:'CR',scope:'run',type:'single'}]}}}};h.api.setSelection({run_id:'r',workflow_id:'w',job_id:'j'});h.api.setState({run});h.view.readInputs=()=>({inputs:{},revision:2});h.api.previewInputProposal({proposal_kind:'inputs',run_id:'r',workflow_id:'w',job_id:'j',base_revision:2,proposal:{value:'draft'},unresolved_fields:[{field_id:'cr',reason:'options_dependency_required'}]});const proposal=h.renders.at(-1).state.input_proposal;assert.match(proposal.warnings[0],/CR · 선행 입력/);assert.equal(proposal.values.cr,undefined);assert.equal(h.calls.length,0);});

test('cached workspace stays visible through delayed chat routes without accepting late old-route reads',async()=>{
 const h=controller(),original=deferred(),current=deferred();await h.api.refresh();const kept=h.api.snapshot().state;
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?(h.context.location.pathname==='/c/old'?original.promise:current.promise):{ok:true});
 h.context.location.pathname='/c/old';const start=h.renders.length;h.api.sync();h.context.location.pathname='/c/current';h.api.sync();
 assert.ok(h.renders.slice(start).every(value=>value.state!==null));assert.equal(h.api.snapshot().state,kept);
 original.resolve({ok:true,capabilities:{actor_id:'a'},workflows:[{id:'late'}],runs:[]});await new Promise(setImmediate);assert.equal(h.api.snapshot().state,kept);
 current.resolve({ok:true,capabilities:{actor_id:'a'},workflows:[{id:'current'}],runs:[]});await new Promise(setImmediate);assert.equal(h.api.snapshot().state.workflows[0].id,'current');
});
test('Native capability refresh never replaces the retained selected workspace or its operations',async()=>{
 const h=controller();h.api.setSelection({system_id:'EMS',workflow_id:'w',run_id:'r'});
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a'},workflow:{id:'w'},run:{id:'r',jobs:{}},workflows:[{id:'w'}],runs:[{id:'r'}]}:{ok:true,requests:[{id:'kept'}]});await h.api.refresh();const kept=h.api.snapshot().state;
 h.context.location.pathname='/workspace/skills';h.setReply(()=>({ok:true,capabilities:{actor_id:'a',native_access_available:true,native_access:{skills:true}},workflow:null,run:null,workflows:[],runs:[]}));await h.api.refresh();
 assert.equal(h.api.snapshot().state,kept);assert.equal(h.api.snapshot().state.operations.requests[0].id,'kept');assert.equal(h.api.snapshot().native_capabilities.native_access.skills,true);
 assert.equal(h.calls.at(-1).url,'/api/ees-work/workspace?');
});
test('new target loads once while returning target uses only its own system and factory snapshot',async()=>{
 const h=controller(),reply=call=>call.url.startsWith('/api/ees-work/workspace?')?(()=>{const query=new URL(call.url,'http://native.test').searchParams,id=query.get('workflow_id'),system=query.get('system_id'),factory=query.get('factory_id');return {ok:true,capabilities:{actor_id:'a'},workflows:[{id,system_id:system,published_version:1}],runs:[],workflow:{id,system_id:system,published_version:1,private:factory},systems:['EMS','FDC']};})():{ok:true};
 h.setReply(reply);await h.api.select({system_id:'EMS',factory_id:'f1',workflow_id:'w1'});const first=h.api.snapshot().state;await h.api.select({workflow_id:'w2'});const pending=deferred();h.setReply(()=>pending.promise);
 const returning=h.api.select({workflow_id:'w1'});assert.equal(h.api.snapshot().state,first);assert.equal(h.api.snapshot().target_loading,false);assert.equal(h.renders.at(-1).state.workflow.private,'f1');
 const other=h.api.select({factory_id:'f2',workflow_id:'w1'});assert.equal(h.api.snapshot().state.workflow,null);assert.equal(h.api.snapshot().state.workflows.length,0);assert.equal(h.api.snapshot().target_loading,true);assert.equal(h.api.reference().kind,'none');
 pending.resolve({ok:true,capabilities:{actor_id:'a'},workflows:[],runs:[],workflow:{id:'w1',published_version:1,private:'f2'}});await Promise.all([returning,other]);assert.equal(h.api.snapshot().state.workflow.private,'f2');
});
test('first scope keeps its navigation catalog but marks lists unread until workspace and operations both arrive',async()=>{
 for(const destination of [{system_id:'APC',factory_id:''},{system_id:'EMS',factory_id:'unvisited'}]){
  const h=controller(),workspace=deferred(),operations=deferred(),catalog={systems:['EMS','APC'],factories:[{id:'unvisited',system_id:'EMS'}]};
  h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,...catalog,capabilities:{actor_id:'a'},workflows:[{id:'old',system_id:'EMS'}],runs:[]}:{ok:true});
  await h.api.select({system_id:'EMS',factory_id:'',workflow_id:'old',collapsed:['setup']});
  h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?workspace.promise:operations.promise);
  const changed=h.api.select({...destination,workflow_id:'',run_id:'',tab:'overview'});
  let rendered=h.renders.at(-1);assert.equal(rendered.scope_loading,true);assert.notEqual(rendered.state,null);assert.deepEqual(Array.from(rendered.state.systems),catalog.systems);assert.deepEqual(Array.from(rendered.selection.collapsed),['setup']);
  workspace.resolve({ok:true,...catalog,capabilities:{actor_id:'a'},workflows:[],runs:[]});await new Promise(setImmediate);
  assert.equal(h.renders.at(-1).scope_loading,true,'workspace response alone cannot claim the combined lists are empty');
  operations.resolve({ok:true});await changed;assert.equal(h.renders.at(-1).scope_loading,false);assert.equal(h.api.snapshot().state.workflows.length,0);
 }
});
test('returning to a received scope reuses its lists even when its previous selected workflow differs',async()=>{
 const h=controller();h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a'},systems:['EMS','APC'],workflows:[{id:'kept',system_id:'EMS',published_version:1}],runs:[{id:'run'}],workflow:{id:'kept',published_version:1}}:{ok:true});
 await h.api.select({system_id:'EMS',workflow_id:'kept'});
 const pending=deferred();h.setReply(()=>pending.promise);const away=h.api.select({system_id:'APC',workflow_id:''});const back=h.api.select({system_id:'EMS',workflow_id:''});
 const rendered=h.renders.at(-1);assert.equal(rendered.scope_loading,false);assert.equal(rendered.state.workflows[0]?.id,'kept');assert.equal(rendered.state.runs[0]?.id,'run');assert.equal(rendered.state.workflow,null);
 pending.resolve({ok:true,capabilities:{actor_id:'a'},systems:['EMS','APC'],workflows:[],runs:[]});await Promise.all([away,back]);
});
test('unreceived scope panels never render empty My Work or history before their first response',()=>{
 for(const tab of ['overview','records']){
  const host={dataset:{},isConnected:true,querySelector:()=>null,querySelectorAll:()=>[],setAttribute(){},innerHTML:''};
  const context=renderer({document:{activeElement:null,querySelector:()=>null}});context.window.__eesSourceShellV1={hosts:()=>({panel:host}),publish(){}};
  const view=run(context,'createWorkView({callbacks:{}})'),state={capabilities:{actor_id:'a'},workflows:[],runs:[]},selection={mode:'work',tab,system_id:'APC'};
  view.render({state,selection,scope_loading:true});assert.match(host.innerHTML,/data-ees-scope-loading="panel"[^>]*>받는 중/);assert.doesNotMatch(host.innerHTML,/업무 절차를 선택해 주세요|아직 업무가 없습니다|저장된 진행 건이 없습니다/);
  run(context,'createWorkView({callbacks:{}})').render({state,selection,scope_loading:false});assert.match(host.innerHTML,tab==='overview'?/아직 업무가 없습니다/:/저장된 진행 건이 없습니다/);
 }
});
test('denied target removes cached private evidence and cannot restore it on a later visit',async()=>{
 for(const status of [401,403,404]){const h=controller();h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a'},workflow:{id:'w',private:'protected'},workflows:[{id:'w'}],runs:[]}:{ok:true});await h.api.select({workflow_id:'w'});await h.api.select({workflow_id:''});
 h.setReply(()=>({httpError:true,status,error:{message:'access removed'}}));await h.api.select({workflow_id:'w'});assert.equal(h.api.snapshot().state,null);assert.match(h.api.snapshot().error,/access removed/);
 const pending=deferred();h.setReply(()=>pending.promise);const different=h.api.select({workflow_id:''}),returning=h.api.select({workflow_id:'w'});assert.equal(h.api.snapshot().state,null);assert.equal(h.api.snapshot().target_loading,true);pending.resolve({httpError:true,status,error:{message:'access removed'}});await Promise.all([different,returning]);}
});
test('transient background read failure retains last workspace and explicit error',async()=>{
 const h=controller();await h.api.refresh();const kept=h.api.snapshot().state;h.setReply(()=>({httpError:true,status:503,error:{message:'temporary outage'}}));await h.api.refresh();assert.equal(h.api.snapshot().state,kept);assert.match(h.api.snapshot().error,/temporary outage/);assert.equal(h.renders.at(-1).state.capabilities.actor_id,'a');
});
test('unchanged refresh preserves section identities while a changed section alone gets a new value',async()=>{
 const h=controller();let name='first';h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a'},systems:['EMS'],workflows:[{id:'w',name}],runs:[]}:{ok:true,models:[{id:'m'}]});await h.api.refresh();const first=h.api.snapshot().state;await h.api.refresh();assert.equal(h.api.snapshot().state.workflows,first.workflows);assert.equal(h.api.snapshot().state.operations,first.operations);
 name='changed';await h.api.refresh();assert.notEqual(h.api.snapshot().state.workflows,first.workflows);assert.equal(h.api.snapshot().state.systems,first.systems);assert.equal(h.api.snapshot().state.operations,first.operations);
});
test('token reset cannot render or restore a prior account cached workspace while new reads wait',async()=>{
 const h=controller();h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a'},workflow:{id:'w',private:'account-a'},workflows:[{id:'w'}],runs:[]}:{ok:true});await h.api.select({workflow_id:'w'});
 const pending=deferred();h.setReply(()=>pending.promise);h.setAuth('account-b-token');h.api.sync();assert.equal(h.api.snapshot().state,null);const selection=h.api.select({workflow_id:'w'});assert.equal(h.api.snapshot().state,null);pending.resolve({ok:true,capabilities:{actor_id:'b'},workflows:[],runs:[]});await selection;assert.doesNotMatch(JSON.stringify(h.api.snapshot().state),/account-a/);
});

test('semantic scope and target denial clears protected state even when a transport reports HTTP 200 or 400',async()=>{
 for(const status of [200,400])for(const code of ['scope_forbidden','run_not_found','workflow_not_found','access_denied']){
  const h=controller();h.api.setState({capabilities:{actor_id:'a'},run:{id:'r',attempts:[{private:'protected'}]}});h.setReply(()=>({ok:false,status,error:{code,message:'current access denied'}}));
  await h.api.refresh();assert.equal(h.api.snapshot().state,null,`${status}/${code}`);assert.deepEqual(Object.keys(h.api.snapshot().native_capabilities),[]);assert.match(h.api.snapshot().error,/current access denied/);
 }
});
test('failed work result or history lookup blocks evidence and references while preserving private form drafts and navigation state',async()=>{
 for(const tab of ['current','history','records','historical_reference']){
  const h=controller();let resets=0;h.view.reset=()=>resets++;
  h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a'},workflow:{id:'w',revision:1},run:{id:'r',workflow_id:'w',revision:1,jobs:{},attempts:[{id:'a',inputs:{note:'private-result'}}]},workflows:[{id:'w'}],runs:[]}:{ok:true});
  await h.api.select({mode:'work',tab,workflow_id:'w',run_id:'r'});const kept=h.api.snapshot().state;
  h.setReply(()=>({httpError:true,status:503,error:{code:'workspace_unavailable',message:'failed current lookup'}}));await h.api.refresh();
  assert.equal(h.api.snapshot().state,kept);assert.equal(h.api.snapshot().evidence_unavailable,true,tab);assert.equal(h.api.reference().kind,'none');assert.equal(resets,0);assert.equal(h.renders.at(-1).evidence_unavailable,true);
  h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a'},workflows:[{id:'w'}],runs:[]}:{ok:true});await h.api.select({mode:'author',tab:'overview',workflow_id:'',run_id:''});assert.equal(h.api.snapshot().evidence_unavailable,false);
  const pending=deferred();h.setReply(()=>pending.promise);const returning=h.api.select({mode:'work',tab,workflow_id:'w',run_id:'r'});assert.equal(h.api.snapshot().state.run,null);assert.equal(h.api.snapshot().target_loading,true);pending.resolve({httpError:true,status:503,error:{message:'still unavailable'}});await returning;
 }
});
test('ordinary author background read outage keeps the live editor and its cached state without the work evidence block',async()=>{
 const h=controller();h.api.setSelection({mode:'author',tab:'overview',workflow_id:'w'});h.api.setState({capabilities:{actor_id:'a',can_author:true},workflow:{id:'w',revision:2,draft:{name:'saved'}}});const kept=h.api.snapshot().state;let resets=0,rendered=0;h.view.reset=()=>resets++;h.designer.render=()=>rendered++;
 h.setReply(()=>({httpError:true,status:503,error:{message:'temporary author read outage'}}));await h.api.refresh();assert.equal(h.api.snapshot().state,kept);assert.equal(h.api.snapshot().evidence_unavailable,false);assert.equal(resets,0);assert.equal(rendered,1);
});

test('received scope fallback preserves common operations but removes prior run requests and scope runs',async()=>{
 const h=controller(),operations={ok:true,tools:[{id:'known-tool'}],schedules:[{id:'known-schedule',enabled:true,next_at:1792015200}],slots:[{id:'known-slot'}],automatic_statuses:[{workflow_id:'kept',status:'running'}],actionable:[],models:[{id:'known-model'}],requests:[{id:'private-request',inputs:{secret:'prior-run'}}],scope_runs:[{id:'private-execution',run_id:'old-run'}]};
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a'},systems:['EMS','APC'],workflows:[{id:'kept',system_id:'EMS'}],runs:[],workflow:{id:'kept'},run:{id:'old-run',jobs:{}}}:operations);
 await h.api.select({system_id:'EMS',workflow_id:'kept',run_id:'old-run'});
 const pending=deferred();h.setReply(()=>pending.promise);const away=h.api.select({system_id:'APC',workflow_id:'',run_id:''});assert.equal(Object.keys(h.renders.at(-1).state.operations).length,0);
 const back=h.api.select({system_id:'EMS',workflow_id:'',run_id:''}),rendered=h.renders.at(-1);
 assert.equal(rendered.scope_loading,false);for(const name of ['tools','schedules','slots','automatic_statuses','models']){assert.ok(Array.isArray(rendered.state.operations[name]),name+' list is retained');assert.deepEqual(JSON.parse(JSON.stringify(rendered.state.operations[name])),operations[name],name+' survives');}
 assert.equal(rendered.state.run,null);assert.deepEqual(Array.from(rendered.state.operations.requests),[]);assert.deepEqual(Array.from(rendered.state.operations.scope_runs),[]);assert.doesNotMatch(JSON.stringify(rendered.state.operations),/private-request|private-execution|prior-run/);
 pending.resolve({ok:true,capabilities:{actor_id:'a'},systems:['EMS','APC'],workflows:[],runs:[]});await Promise.all([away,back]);
});

function inputProposalPanel({proposal=null,applied=null}={}){
 const host={dataset:{},isConnected:true,querySelector:()=>null,querySelectorAll:()=>[],setAttribute(){},innerHTML:''};
 const context=renderer({document:{activeElement:null,querySelector:()=>null}});context.window.__eesSourceShellV1={hosts:()=>({panel:host}),publish(){}};
 // This renderer-only host has no DOM tree; Native tests cover incremental patching.
 run(context,'workPatchContent=(host,html)=>{host.innerHTML=html;};');
 const view=run(context,'createWorkView({callbacks:{}})'),state={capabilities:{actor_id:'a'},run:{id:'r',workflow_id:'w',revision:2,status:'open',inputs:{first:'사람이 쓴 값',other:'유지'},jobs:{j:{can_execute:true}},definition:{nodes:{j:{id:'j',name:'입력 확인',type:'j',mode:'tool',result_block:'values',inputs:[{id:'first',name:'첫 칸',type:'text',scope:'run'},{id:'other',name:'다른 칸',type:'text',scope:'run'}]}}}},input_proposal:proposal,input_proposal_applied:applied},selection={mode:'work',tab:'current',system_id:'EMS',workflow_id:'w',run_id:'r',job_id:'j'};
 view.render({state,selection});return {host,view,state,selection,context,render:()=>view.render({state,selection})};
}
test('registered API list keeps physical checkbox choices on repaint and ignores read-only history',()=>{
 const h=inputProposalPanel(),job=h.state.run.definition.nodes.j,saved=h.state.run.jobs.j;
 Object.assign(job,{result_block:'list_confirm',api_binding:{outputs:['title']}});
 Object.assign(saved,{attempt_id:'attempt',result_revision:1,result:{source:'api',items:[
  {id:'row-1',row:{title:'첫 문서'}},{id:'row-2',row:{title:'두 번째 문서'}}]}});
 h.render();
 assert.match(h.host.innerHTML,/class="ew-result" data-result-block="list_confirm"/);
 assert.match(h.host.innerHTML,/ew-api-table/);
 assert.match(h.host.innerHTML,/목록 확정 \(2건\)/);
 const checkbox={dataset:{itemId:'row-2'},checked:false,disabled:false};
 h.host.querySelector=selector=>selector==='.ew-result[data-result-block="list_confirm"]'?{
  querySelectorAll:s=>s==='[data-list-include]'?[checkbox]:[]
 }:null;
 h.view.refreshResults();
 assert.match(h.host.innerHTML,/목록 확정 \(1건\)/);
 assert.equal(h.view.readList().items[1].selected,false);
 checkbox.disabled=true;checkbox.checked=true;
 h.view.refreshResults();
 assert.equal(h.view.readList().items[1].selected,false);
});
test('chat input preview highlights proposed fields without changing controls or exposing JSON',()=>{
 const h=inputProposalPanel({proposal:{values:{first:'제안한 값'},warnings:['선택 목록 확인 필요']}}),out=h.host.innerHTML;
 assert.match(out,/class="ew-input-row ew-input-proposed" data-proposal-field="first"/);assert.doesNotMatch(out,/data-proposal-field="other"/);
 assert.match(out,/name="first"[^>]*value="사람이 쓴 값"/);assert.match(out,/ew-input-proposal-value">제안 · 제안한 값/);assert.match(out,/name="other"[^>]*value="유지"/);
 assert.match(out,/업무 도우미 제안 · 반영 전/);assert.match(out,/업무 도우미 입력 제안 · 1칸 · 반영하거나 버린 뒤 저장합니다/);assert.match(out,/선택 목록 확인 필요/);
 assert.match(out,/data-action="discard_input_proposal"[^>]*>버리기</);assert.match(out,/data-action="apply_input_proposal"[^>]*>반영</);
 assert.doesNotMatch(out,/propose_inputs|AI 입력 초안|<pre>|data-action="save_inputs"|data-action="execute"/);
 assert.equal(h.view.readInputs().inputs.first,'사람이 쓴 값');assert.equal(h.view.readInputs().dirty,false);
});
test('applied input proposal displays unsaved state and both explicit input actions',()=>{
 const h=inputProposalPanel();h.view.applyInputValues({first:'반영한 값'});h.state.input_proposal_applied={values:{first:'반영한 값'},at:'2026-10-20T12:00:00Z'};h.render();
 assert.match(h.host.innerHTML,/ew-input-proposal-applied[^>]*>저장 전</);assert.doesNotMatch(h.host.innerHTML,/반영됨 · /);assert.match(h.host.innerHTML,/name="first"[^>]*value="반영한 값"/);assert.match(h.host.innerHTML,/ew-input-proposal-source">도우미/);
 assert.match(h.host.innerHTML,/ew-input-applied-bar/);assert.match(h.host.innerHTML,/저장해야 실행할 수 있습니다/);assert.match(h.host.innerHTML,/data-action="discard_inputs"[^>]*>최신 값으로 돌아가기</);assert.equal((h.host.innerHTML.match(/data-action="save_inputs"/g)||[]).length,1);assert.match(h.host.innerHTML,/data-action="save_inputs"[^>]*>입력 저장</);
 assert.doesNotMatch(h.host.innerHTML,/data-action="execute"|ew-input-proposed|apply_input_proposal/);assert.equal(h.view.readInputs().dirty,true);assert.equal(h.state.run.inputs.first,'사람이 쓴 값');
});
test('input proposal formatting keeps typed false zero choices and escaped text readable',()=>{
 assert.equal(html('workInputProposalValue({type:"boolean"},false)'),'아니요');assert.equal(html('workInputProposalValue({type:"number"},0)'),'0');
 assert.equal(html('workInputProposalValue({type:"single",options:[{value:"code",label:"표시 이름"}]},"code")'),'표시 이름');
 const out=html('workInputHTML({id:"value",type:"text"},"kept",{proposal:{value:"<script>bad</script>"}})');assert.match(out,/value="kept"/);assert.match(out,/&lt;script&gt;/);assert.doesNotMatch(out,/<script>/);
 assert.match(html('workInputProposalBar({values:{a:1,b:2}},{result_block:"change_request"})'),/2칸 · 반영하거나 버린 뒤 요청합니다/);
});
test('pending input proposal blocks save and execution until explicitly discarded or applied',async()=>{
 const h=controller(),run={id:'r',workflow_id:'w',revision:2,definition:{nodes:{j:{inputs:[{id:'value',scope:'run',type:'text'}]}}}};h.api.setSelection({run_id:'r',workflow_id:'w',job_id:'j',tab:'current'});h.api.setState({run});h.view.readInputs=()=>({inputs:{value:'kept'},revision:2});
 h.api.previewInputProposal({proposal_kind:'inputs',run_id:'r',workflow_id:'w',job_id:'j',base_revision:2,proposal:{value:'suggested'}});
 for(const action of ['save_inputs','execute','execute_scope','confirm','request_intent'])await h.api.handleClick({dataset:{action,nodeId:'j'}});
 assert.equal(h.calls.length,0);await h.api.handleClick({dataset:{action:'discard_input_proposal'}});assert.equal(h.renders.at(-1).state.input_proposal,null);assert.equal(h.view.readInputs().inputs.value,'kept');assert.equal(h.calls.length,0);
});
test('panel no longer exposes authoring or execution proposal request transports',async()=>{
 const h=controller();assert.equal(h.designer.callbacks.propose,undefined);await h.api.handleClick({dataset:{action:'propose_inputs'}});assert.equal(h.calls.length,0);assert.doesNotMatch(launcherSource,/workspace\/proposal|ees-input-proposal-prompt|function proposeInputs\(/);
});
test('input proposal application preserves account target and saved version rejection',()=>{
 for(const change of ['account','job','version']){const h=controller(),run={id:'r',workflow_id:'w',revision:2,definition:{nodes:{j:{inputs:[{id:'value',scope:'run'}]}}}};h.api.setSelection({run_id:'r',workflow_id:'w',job_id:'j',tab:'current'});h.api.setState({run});h.view.readInputs=()=>({inputs:{value:'kept'},revision:2});let applied=false;h.view.applyInputValues=()=>{applied=true;};h.api.previewInputProposal({proposal_kind:'inputs',run_id:'r',workflow_id:'w',job_id:'j',base_revision:2,proposal:{value:'suggested'}});
 if(change==='account')h.setAuth('another-account');else if(change==='job')h.api.setSelection({job_id:'different'});else h.api.setState({run:{...run,revision:3}});assert.throws(()=>h.api.applyInputProposal(),/바뀌었습니다/);assert.equal(applied,false);assert.equal(h.calls.length,0);}
});

for(const [block,mode,hint] of [['change_request','tool','저장해야 요청할 수 있습니다'],['human_confirm','human','저장해야 확인할 수 있습니다'],['values','tool','저장해야 실행할 수 있습니다']])test('A4a applied input footer explains the next '+block+' action',()=>{
 const h=inputProposalPanel();Object.assign(h.state.run.definition.nodes.j,{mode,result_block:block});h.view.applyInputValues({first:'반영한 값'});h.state.input_proposal_applied={values:{first:'반영한 값'},at:'2026-10-20T12:00:00Z'};h.render();
 assert.ok(h.host.innerHTML.includes(hint));assert.match(h.host.innerHTML,/data-action="discard_inputs"[^>]*>최신 값으로 돌아가기</);assert.match(h.host.innerHTML,/data-action="save_inputs"[^>]*>입력 저장</);
});
function inputProposalController(){
 const h=controller(),panel=inputProposalPanel();h.api.setSelection(panel.selection);h.api.setState(panel.state);
 for(const method of ['readInputs','applyInputValues','discardInputs','clearInputs','capture'])h.view[method]=panel.view[method];
 h.view.render=snapshot=>{h.renders.push(snapshot);panel.view.render(snapshot);};
 const preview=()=>h.api.previewInputProposal({proposal_kind:'inputs',run_id:'r',workflow_id:'w',job_id:'j',base_revision:2,proposal:{first:'제안한 값',other:'다른 제안'}});
 return {...h,panel,preview};
}
test('discarding applied inputs restores all saved values and removes proposal attribution without a save',async()=>{
 const h=inputProposalController();h.preview();h.api.applyInputProposal();assert.equal(h.view.readInputs().inputs.first,'제안한 값');
 await h.api.handleClick({dataset:{action:'discard_inputs'}});
 assert.equal(h.view.readInputs().inputs.first,'사람이 쓴 값');assert.equal(h.view.readInputs().inputs.other,'유지');assert.equal(h.view.readInputs().dirty,false);
 assert.equal(h.renders.at(-1).state.input_proposal_applied,null);assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-applied|ew-input-proposal-source|ew-input-applied-bar/);assert.equal(h.calls.length,0);
});
test('same-job history and settings tab visits retain pending input proposal and permit a later apply',async()=>{
 const h=inputProposalController();h.preview();
 for(const tab of ['history','settings','current']){await h.api.select({tab},{fetch:false});assert.equal(h.renders.at(-1).state.input_proposal.values.first,'제안한 값');}
 assert.match(h.panel.host.innerHTML,/업무 도우미 입력 제안 · 2칸/);h.api.applyInputProposal();assert.equal(h.view.readInputs().inputs.first,'제안한 값');assert.equal(h.calls.length,0);
});
test('same-job history and settings tab visits retain applied input attribution and unsaved values',async()=>{
 const h=inputProposalController();h.preview();h.api.applyInputProposal();
 for(const tab of ['history','settings','current']){await h.api.select({tab},{fetch:false});assert.equal(h.renders.at(-1).state.input_proposal_applied.values.first,'제안한 값');}
 assert.equal(h.view.readInputs().inputs.first,'제안한 값');assert.match(h.panel.host.innerHTML,/ew-input-proposal-source">도우미/);assert.match(h.panel.host.innerHTML,/저장 전/);assert.equal(h.calls.length,0);
});
for(const kind of ['pending','applied'])test('changing input proposal task or scope clears '+kind+' state',async()=>{
 for(const patch of [{job_id:'other'},{run_id:'other'},{workflow_id:'other'},{system_id:'other'},{factory_id:'other'},{mode:'author'}]){
  const h=inputProposalController();h.preview();if(kind==='applied')h.api.applyInputProposal();await h.api.select(patch,{fetch:false});
  assert.equal(h.renders.at(-1).state?.input_proposal??null,null);assert.equal(h.renders.at(-1).state?.input_proposal_applied??null,null);
 }
});
test('an account change cannot retain input proposal state through tab navigation',async()=>{
 for(const applied of [false,true]){const h=inputProposalController();h.preview();if(applied)h.api.applyInputProposal();h.setAuth('account-b');await h.api.select({tab:'history'},{fetch:false});assert.equal(h.renders.at(-1).state?.input_proposal??null,null);assert.equal(h.renders.at(-1).state?.input_proposal_applied??null,null);}
});
for(const action of ['confirm_list','confirm','confirm_verdicts','request_intent','execute','execute_scope'])test('pending input proposal explains blocked result action '+action,async()=>{
 const h=inputProposalController();h.preview();await h.api.handleClick({dataset:{action,nodeId:'j'}});
 assert.equal(h.calls.length,0);assert.equal(h.renders.at(-1).error,'업무 도우미 입력 제안을 먼저 반영하거나 버려 주세요.');assert.match(h.panel.host.innerHTML,/업무 도우미 입력 제안을 먼저 반영하거나 버려 주세요\./);
});
for(const action of ['apply_input_proposal','discard_input_proposal'])test('resolving input proposal clears its blocked-action guidance via '+action,async()=>{
 const h=inputProposalController();h.preview();await h.api.handleClick({dataset:{action:'confirm_list'}});assert.match(h.renders.at(-1).error,/입력 제안을 먼저/);
 await h.api.handleClick({dataset:{action}});assert.equal(h.renders.at(-1).error,'');assert.doesNotMatch(h.panel.host.innerHTML,/업무 도우미 입력 제안을 먼저 반영하거나 버려 주세요\./);assert.equal(h.calls.length,0);
});

for(const factoryId of ['', 'factory-a'])test('pending run input proposal permits independent settings save for '+(factoryId||'workflow'),async()=>{
 const h=controller(),run={id:'r',workflow_id:'w',revision:2,definition:{nodes:{j:{id:'j',inputs:[{id:'value',scope:'run'},{id:'shared',scope:'workflow'}]}}}},settings={factory_id:factoryId,revision:4,values:{shared:'saved setting'}};
 h.api.setSelection({system_id:'EMS',factory_id:factoryId,run_id:'r',workflow_id:'w',job_id:'j',tab:'current'});h.api.setState({run,settings});h.view.readInputs=()=>({inputs:{value:'kept'},revision:2});
 h.api.previewInputProposal({proposal_kind:'inputs',run_id:'r',workflow_id:'w',job_id:'j',base_revision:2,proposal:{value:'suggested'}});await h.api.select({tab:'settings'},{fetch:false});
 h.view.readInputs=()=>({inputs:{shared:'edited setting'},revision:4,settings:true,key:'settings-key',serial:1});let saved;h.view.clearInputs=(...args)=>{saved=args;};
 h.setReply(call=>call.body?.action==='save_settings'?{ok:true,revision:5}:call.url.startsWith('/api/ees-work/workspace?')?{ok:true,run:{...run,revision:3},settings:{...settings,revision:5,values:{shared:'edited setting'}},capabilities:{actor_id:'a'}}:{ok:true});
 await h.api.handleClick({dataset:{action:'save_inputs'}});
 const writes=h.calls.filter(call=>call.body?.action);assert.equal(writes.length,1);assert.equal(writes[0].body.action,'save_settings');assert.equal(writes[0].body.factory_id,factoryId);assert.equal(writes[0].body.values.shared,'edited setting');assert.equal(writes[0].body.expected_revision,4);assert.equal(saved[0],'settings-key');assert.equal(h.renders.at(-1).state.input_proposal.values.value,'suggested');
 // Changed effective settings can increment the run revision; retaining the
 // proposal must not weaken its saved-version guard.
 await h.api.select({tab:'current'},{fetch:false});h.view.readInputs=()=>({inputs:{value:'kept'},revision:3});assert.throws(()=>h.api.applyInputProposal(),/바뀌었습니다/);assert.equal(h.calls.filter(call=>call.body?.action).length,1);
});
test('proposal received on settings snapshots the unsaved current inputs and applies after returning',async()=>{
 const h=inputProposalController();h.panel.state.settings={revision:4,values:{shared:'saved setting'}};h.panel.state.run.definition.nodes.j.inputs.push({id:'shared',name:'업무 값',type:'text',scope:'workflow'});
 h.view.applyInputValues({first:'직접 쓴 값',other:'직접 남긴 값'});await h.api.select({tab:'settings'},{fetch:false});assert.equal(h.view.readInputs().inputs.shared,'saved setting');
 h.api.previewInputProposal({proposal_kind:'inputs',run_id:'r',workflow_id:'w',job_id:'j',base_revision:2,proposal:{first:'제안한 값'}});
 assert.equal(h.view.readInputs().inputs.shared,'saved setting');await h.api.select({tab:'current'},{fetch:false});assert.equal(h.view.readInputs().inputs.first,'직접 쓴 값');
 h.api.applyInputProposal();assert.equal(h.view.readInputs().inputs.first,'제안한 값');assert.equal(h.view.readInputs().inputs.other,'직접 남긴 값');assert.equal(h.panel.state.run.inputs.first,'사람이 쓴 값');
 await h.api.select({tab:'settings'},{fetch:false});assert.equal(h.view.readInputs().inputs.shared,'saved setting');assert.equal(h.view.readInputs().inputs.first,undefined);assert.equal(h.calls.length,0);
});
test('settings-tab proposal still rejects later current-input changes',async()=>{
 const h=inputProposalController();h.panel.state.settings={revision:4,values:{shared:'saved setting'}};await h.api.select({tab:'settings'},{fetch:false});h.preview();await h.api.select({tab:'current'},{fetch:false});
 h.view.applyInputValues({first:'제안 뒤 직접 수정'});assert.throws(()=>h.api.applyInputProposal(),/바뀌었습니다/);assert.equal(h.view.readInputs().inputs.first,'제안 뒤 직접 수정');assert.equal(h.calls.length,0);
});

function proposalSaveReply(h,{pending=null,failure=false}={}){
 const original=h.panel.state;let savedRun=original.run,savedSettings=original.settings;
 h.setReply(async call=>{
  if(call.body?.action==='save_inputs'){
   if(failure)return {ok:false,httpError:true,status:409,error:{message:'저장 거부'}};
   if(pending)await pending.promise;
   savedRun={...savedRun,revision:savedRun.revision+1,inputs:{...call.body.inputs}};return {ok:true,revision:savedRun.revision};
  }
  if(call.body?.action==='save_settings'){savedSettings={...savedSettings,revision:savedSettings.revision+1,values:{...call.body.values}};return {ok:true,revision:savedSettings.revision};}
  if(call.url.startsWith('/api/ees-work/workspace?'))return {...original,ok:true,run:savedRun,settings:savedSettings};
  return {ok:true};
 });
}
test('successful run input save retires applied provenance before later manual edits',async()=>{
 const h=inputProposalController();h.preview();h.api.applyInputProposal();proposalSaveReply(h);await h.api.handleClick({dataset:{action:'save_inputs'}});
 assert.equal(h.view.readInputs().dirty,false);assert.equal(h.renders.at(-1).state.input_proposal_applied,null);assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-applied|ew-input-proposal-source|ew-input-applied-bar/);
 h.view.applyInputValues({other:'나중에 직접 수정'});assert.equal(h.view.readInputs().dirty,true);assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-applied|ew-input-proposal-source|ew-input-applied-bar/);assert.equal(h.calls.filter(call=>call.body?.action==='save_inputs').length,1);
});
test('failed run input save retains applied provenance and the input draft',async()=>{
 const h=inputProposalController();h.preview();h.api.applyInputProposal();proposalSaveReply(h,{failure:true});await h.api.handleClick({dataset:{action:'save_inputs'}});
 assert.equal(h.view.readInputs().dirty,true);assert.equal(h.view.readInputs().inputs.first,'제안한 값');assert.equal(h.renders.at(-1).state.input_proposal_applied.values.first,'제안한 값');assert.match(h.panel.host.innerHTML,/ew-input-proposal-source/);assert.match(h.api.snapshot().error,/저장 거부/);
});
test('run input acknowledgement keeps edits made during save while retiring the saved proposal marker',async()=>{
 const h=inputProposalController(),pending=deferred();h.preview();h.api.applyInputProposal();proposalSaveReply(h,{pending});const saving=h.api.handleClick({dataset:{action:'save_inputs'}});
 assert.equal(h.calls.filter(call=>call.body?.action==='save_inputs').length,1);h.view.applyInputValues({other:'저장 중에 직접 수정'});pending.resolve();await saving;
 const draft=h.view.readInputs();assert.equal(draft.inputs.first,'제안한 값');assert.equal(draft.inputs.other,'저장 중에 직접 수정');assert.equal(draft.dirty,true);assert.equal(draft.conflict,false);assert.equal(draft.revision,3);assert.equal(h.api.snapshot().state.run.inputs.other,'다른 제안');assert.equal(h.renders.at(-1).state.input_proposal_applied,null);assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-source|ew-input-applied-bar/);
});
for(const action of ['save_inputs','discard_inputs'])test('settings '+action+' preserves the independent applied run-input marker',async()=>{
 const h=inputProposalController();h.panel.state.settings={revision:4,values:{shared:'기존 설정'}};h.panel.state.run.definition.nodes.j.inputs.push({id:'shared',name:'업무 값',type:'text',scope:'workflow'});h.preview();h.api.applyInputProposal();await h.api.select({tab:'settings'},{fetch:false});
 if(action==='save_inputs'){const read=h.view.readInputs;h.view.readInputs=options=>{const draft=read(options);return draft.settings?{...draft,inputs:{shared:'수정한 설정'}}:draft;};proposalSaveReply(h);}
 await h.api.handleClick({dataset:{action}});await h.api.select({tab:'current'},{fetch:false});assert.equal(h.view.readInputs().inputs.first,'제안한 값');assert.equal(h.view.readInputs().dirty,true);assert.equal(h.renders.at(-1).state.input_proposal_applied.values.first,'제안한 값');assert.match(h.panel.host.innerHTML,/ew-input-proposal-source/);assert.match(h.panel.host.innerHTML,/ew-input-applied-bar/);
 assert.equal(h.calls.filter(call=>call.body?.action==='save_inputs').length,0);assert.equal(h.calls.filter(call=>call.body?.action==='save_settings').length,action==='save_inputs'?1:0);
});

function appliedInputEditingController(){
 const h=inputProposalController();h.preview();h.api.applyInputProposal();const doc=h.panel.context.document;
 const fields=['first','other'].map(name=>({id:'ew-run-'+name,name,value:h.view.readInputs().inputs[name],dataset:{workInput:'',inputType:'text'},disabled:false,selectionStart:2,selectionEnd:2,selectionDirection:'none',
  closest:selector=>selector==='[data-ees-work]'?h.panel.host:null,matches:selector=>selector==='[data-work-input]',hasAttribute:attribute=>['id','name'].includes(attribute),getAttribute(attribute){return this[attribute]??null;},focus(){doc.activeElement=this;},setSelectionRange(start,end,direction){this.selectionStart=start;this.selectionEnd=end;this.selectionDirection=direction;}}));
 const form={dataset:{settings:'false',revision:'2'},querySelectorAll:selector=>selector==='[data-work-input]'?fields:[]};
 h.panel.host.querySelector=selector=>selector==='#ees-work-inputs'?form:null;h.panel.host.querySelectorAll=selector=>selector==='button,input,select,textarea,a,summary'?fields:[];h.panel.host.contains=target=>fields.includes(target);doc.activeElement=fields[0];
 return {...h,fields,doc};
}
test('editing one applied text input immediately refreshes attribution and keeps the other field and caret',()=>{
 const h=appliedInputEditingController(),first=h.fields[0],before=h.renders.length;first.value='사람이 직접 수정';h.api.handleEvent({type:'input',target:first,isComposing:false});
 assert.equal(h.renders.length,before+1);assert.equal(h.view.readInputs().inputs.first,'사람이 직접 수정');assert.equal(h.view.readInputs().inputs.other,'다른 제안');assert.equal((h.panel.host.innerHTML.match(/ew-input-proposal-source/g)||[]).length,1);assert.match(h.panel.host.innerHTML,/name="first"[^>]*value="사람이 직접 수정"/);assert.equal(h.doc.activeElement,first);assert.deepEqual([first.selectionStart,first.selectionEnd,first.selectionDirection],[2,2,'none']);assert.equal(h.calls.length,0);
});
test('applied input IME composition keeps its DOM and updates attribution on composition end',()=>{
 const h=appliedInputEditingController(),first=h.fields[0],before=h.renders.length;first.value='ㅎ';h.api.handleEvent({type:'input',target:first,isComposing:true});
 assert.equal(h.renders.length,before);assert.equal(h.doc.activeElement,first);assert.equal((h.panel.host.innerHTML.match(/ew-input-proposal-source/g)||[]).length,2);
 first.value='한글 입력';h.api.handleEvent({type:'compositionend',target:first});assert.equal(h.renders.length,before+1);assert.equal((h.panel.host.innerHTML.match(/ew-input-proposal-source/g)||[]).length,1);assert.equal(h.view.readInputs().inputs.first,'한글 입력');assert.equal(h.doc.activeElement,first);assert.deepEqual([first.selectionStart,first.selectionEnd],[2,2]);assert.equal(h.calls.length,0);
});
test('manually retyping an accepted value cannot restore its retired assistant attribution',()=>{
 const h=appliedInputEditingController(),first=h.fields[0];first.value='사람이 직접 수정';h.api.handleEvent({type:'input',target:first,isComposing:false});
 assert.deepEqual(Object.keys(h.renders.at(-1).state.input_proposal_applied.values),['other']);first.value='제안한 값';h.api.handleEvent({type:'input',target:first,isComposing:false});
 assert.equal(h.view.readInputs().inputs.first,'제안한 값');assert.equal((h.panel.host.innerHTML.match(/ew-input-proposal-source/g)||[]).length,1);assert.equal(h.renders.at(-1).state.input_proposal_applied.values.other,'다른 제안');assert.equal(h.doc.activeElement,first);assert.deepEqual([first.selectionStart,first.selectionEnd],[2,2]);assert.equal(h.calls.length,0);
});
test('restoring all accepted inputs to saved values retires the applied footer before later manual edits',()=>{
 const h=appliedInputEditingController();for(const field of h.fields){field.value=h.panel.state.run.inputs[field.name];h.api.handleEvent({type:'input',target:field,isComposing:false});}
 assert.equal(h.view.readInputs().dirty,false);assert.equal(h.renders.at(-1).state.input_proposal_applied,null);assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-applied|ew-input-proposal-source|ew-input-applied-bar/);
 h.fields[1].value='별도 수동 입력';h.api.handleEvent({type:'input',target:h.fields[1],isComposing:false});h.view.render(h.renders.at(-1));
 assert.equal(h.view.readInputs().dirty,true);assert.equal(h.view.readInputs().inputs.other,'별도 수동 입력');assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-applied|ew-input-proposal-source|ew-input-applied-bar/);assert.equal(h.calls.length,0);
});
test('IME retires only the composed input contribution after composition ends even at its former proposal value',()=>{
 const h=appliedInputEditingController(),first=h.fields[0],before=h.renders.length;first.value='ㅈ';h.api.handleEvent({type:'input',target:first,isComposing:true});
 assert.deepEqual(Object.keys(h.renders.at(-1).state.input_proposal_applied.values),['first','other']);assert.equal(h.renders.length,before);first.value='제안한 값';h.api.handleEvent({type:'compositionend',target:first});
 assert.deepEqual(Object.keys(h.renders.at(-1).state.input_proposal_applied.values),['other']);assert.equal((h.panel.host.innerHTML.match(/ew-input-proposal-source/g)||[]).length,1);assert.equal(h.doc.activeElement,first);assert.deepEqual([first.selectionStart,first.selectionEnd],[2,2]);assert.equal(h.calls.length,0);
});
test('editing one accepted input during save retires it and lets acknowledgement clear the other saved contribution',async()=>{
 const h=appliedInputEditingController(),pending=deferred(),first=h.fields[0];proposalSaveReply(h,{pending});const saving=h.api.handleClick({dataset:{action:'save_inputs'}});
 first.value='저장 중 직접 수정';h.api.handleEvent({type:'input',target:first,isComposing:false});assert.deepEqual(Object.keys(h.renders.at(-1).state.input_proposal_applied.values),['other']);pending.resolve();await saving;
 assert.equal(h.renders.at(-1).state.input_proposal_applied,null);assert.equal(h.view.readInputs().inputs.first,'저장 중 직접 수정');assert.equal(h.view.readInputs().inputs.other,'다른 제안');assert.equal(h.view.readInputs().dirty,true);assert.equal(h.view.readInputs().conflict,false);assert.equal(h.view.readInputs().revision,3);assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-source|ew-input-applied-bar/);assert.equal(h.calls.filter(call=>call.body?.action==='save_inputs').length,1);
});
test('workspace refresh retires accepted values that are now saved before later manual edits',async()=>{
 const h=inputProposalController();h.preview();h.api.applyInputProposal();const original=h.panel.state,saved={...original.run,revision:3,inputs:{...h.view.readInputs().inputs}};
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{...original,ok:true,run:saved}:{ok:true});await h.api.refresh();
 assert.equal(h.view.readInputs().dirty,false);assert.equal(h.view.readInputs().revision,3);assert.equal(h.renders.at(-1).state.input_proposal_applied,null);assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-applied|ew-input-proposal-source|ew-input-applied-bar/);
 h.view.applyInputValues({other:'나중에 직접 수정'});h.view.render(h.renders.at(-1));assert.equal(h.view.readInputs().dirty,true);assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-applied|ew-input-proposal-source|ew-input-applied-bar/);assert.equal(h.calls.filter(call=>call.body).length,0);
});
test('workspace refresh retires only saved contributions and keeps the remaining unsaved proposal value',async()=>{
 const h=inputProposalController();h.preview();h.api.applyInputProposal();const original=h.panel.state,saved={...original.run,revision:3,inputs:{...original.run.inputs,first:'제안한 값'}};
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{...original,ok:true,run:saved}:{ok:true});await h.api.refresh();
 assert.deepEqual(Object.keys(h.renders.at(-1).state.input_proposal_applied.values),['other']);assert.equal(h.view.readInputs().inputs.first,'제안한 값');assert.equal(h.view.readInputs().inputs.other,'다른 제안');assert.equal(h.view.readInputs().dirty,true);assert.equal((h.panel.host.innerHTML.match(/ew-input-proposal-source/g)||[]).length,1);assert.match(h.panel.host.innerHTML,/ew-input-applied-bar/);assert.equal(h.calls.filter(call=>call.body).length,0);
});

function previewValues(h,proposal){return h.api.previewInputProposal({proposal_kind:'inputs',run_id:'r',workflow_id:'w',job_id:'j',base_revision:2,proposal});}
test('applying a proposal identical to saved run values leaves no unsaved state or attribution',()=>{
 const h=inputProposalController();previewValues(h,{first:'사람이 쓴 값',other:'유지'});h.api.applyInputProposal();
 assert.equal(h.view.readInputs().dirty,false);assert.equal(h.view.readInputs().serial,0);assert.equal(h.renders.at(-1).state.input_proposal,null);assert.equal(h.renders.at(-1).state.input_proposal_applied,null);assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-applied|ew-input-proposal-source|ew-input-applied-bar/);assert.equal(h.calls.length,0);
});
test('partial proposal attributes only values that actually change the private draft',()=>{
 const h=inputProposalController();h.view.applyInputValues({other:'사람이 먼저 입력'});previewValues(h,{first:'새 제안',other:'사람이 먼저 입력'});h.api.applyInputProposal();
 assert.deepEqual(Object.keys(h.renders.at(-1).state.input_proposal_applied.values),['first']);assert.equal(h.view.readInputs().inputs.other,'사람이 먼저 입력');assert.equal((h.panel.host.innerHTML.match(/ew-input-proposal-source/g)||[]).length,1);assert.equal(h.calls.length,0);
});
test('receiving and discarding proposal B preserves applied proposal A and its revert action',async()=>{
 const h=inputProposalController();previewValues(h,{first:'제안 A'});h.api.applyInputProposal();const applied=h.renders.at(-1).state.input_proposal_applied;
 previewValues(h,{other:'제안 B'});assert.equal(h.renders.at(-1).state.input_proposal_applied,applied);assert.equal(h.view.readInputs().inputs.first,'제안 A');assert.equal(h.view.readInputs().inputs.other,'유지');assert.match(h.panel.host.innerHTML,/ew-input-proposal-source/);
 await h.api.handleClick({dataset:{action:'discard_input_proposal'}});assert.equal(h.renders.at(-1).state.input_proposal_applied,applied);assert.match(h.panel.host.innerHTML,/ew-input-applied-bar/);assert.match(h.panel.host.innerHTML,/data-action="discard_inputs"/);assert.equal(h.calls.length,0);
});
test('applying proposal B merges its changed values with valid unsaved contributions from A',()=>{
 const h=inputProposalController();previewValues(h,{first:'제안 A'});h.api.applyInputProposal();previewValues(h,{other:'제안 B'});h.api.applyInputProposal();
 const applied=h.renders.at(-1).state.input_proposal_applied;assert.equal(applied.values.first,'제안 A');assert.equal(applied.values.other,'제안 B');assert.equal((h.panel.host.innerHTML.match(/ew-input-proposal-source/g)||[]).length,2);assert.equal(h.calls.length,0);
});
test('a no-op proposal B preserves A without attributing an unchanged manual value',()=>{
 const h=inputProposalController();h.view.applyInputValues({other:'직접 입력'});previewValues(h,{first:'제안 A'});h.api.applyInputProposal();const applied=h.renders.at(-1).state.input_proposal_applied,serial=h.view.readInputs().serial;
 previewValues(h,{first:'제안 A',other:'직접 입력'});h.api.applyInputProposal();assert.equal(h.renders.at(-1).state.input_proposal_applied,applied);assert.equal(h.view.readInputs().serial,serial);assert.deepEqual(Object.keys(applied.values),['first']);assert.equal(h.calls.length,0);
});
test('proposal B drops attribution overwritten by a person and values restored to their saved baseline',()=>{
 const h=inputProposalController();h.preview();h.api.applyInputProposal();h.view.applyInputValues({first:'사람이 수정'});previewValues(h,{other:'새 제안 B'});h.api.applyInputProposal();
 assert.deepEqual(Object.keys(h.renders.at(-1).state.input_proposal_applied.values),['other']);assert.equal(h.view.readInputs().inputs.first,'사람이 수정');
 previewValues(h,{other:'유지'});h.api.applyInputProposal();assert.equal(h.renders.at(-1).state.input_proposal_applied,null);assert.equal(h.view.readInputs().inputs.other,'유지');assert.equal(h.view.readInputs().dirty,true);assert.doesNotMatch(h.panel.host.innerHTML,/ew-input-proposal-source|ew-input-applied-bar/);assert.equal(h.calls.length,0);
});

test('connection token never enters receipt keys or browser storage after a lost response',async()=>{
 const h=controller(),stored=[],body={action:'tool_draft_connection_save',tool_id:'draft',expected_revision:1,expected_connection_revision:0,base_url:'https://example.invalid',token:'synthetic-private-pat',request_id:'connection-attempt-1'};
 h.context.localStorage.setItem=(...args)=>stored.push(args);h.context.sessionStorage={setItem:(...args)=>stored.push(args)};h.setReply(()=>{throw new Error('response lost');});
 await assert.rejects(h.api.operationsCommand(body));const receipts=h.api.snapshot().receipts;assert.equal(receipts.length,1);assert.equal(receipts[0][0],'operations:tool_draft_connection_save:connection-attempt-1');assert.doesNotMatch(JSON.stringify(receipts),/synthetic-private-pat|example.invalid/);assert.deepEqual(stored,[]);
 await assert.rejects(h.api.operationsCommand(body));assert.equal(h.calls[0].body.request_id,h.calls[1].body.request_id);assert.equal(h.calls[1].body.token,'synthetic-private-pat');
 await assert.rejects(h.api.operationsCommand({...body,token:'synthetic-replacement',request_id:'connection-attempt-2'}));assert.equal(h.api.snapshot().receipts.length,2);assert.doesNotMatch(JSON.stringify(h.api.snapshot().receipts),/synthetic-private-pat|synthetic-replacement/);h.setReply(()=>({ok:true}));await h.api.operationsCommand(body);assert.equal(h.api.snapshot().receipts.length,1);
});

test('closing the panel and changing selection end private connection dialogs',async()=>{
 const h=controller();let closes=0;h.designer.closePrivateDialogs=()=>{closes++;};h.api.setState({capabilities:{actor_id:'a'},run:{revision:1}});await h.api.select({mode:'author',tab:'tools'},{fetch:false});assert.equal(closes,1);await h.api.handleClick({dataset:{action:'close_panel'}});assert.equal(closes,2);
});

test('authored execution preparation uses typed question defaults only before a user has captured answers',()=>{
 const data={workflow:{id:'w'}},fields=[{id:'text',type:'text',required:true,authored_schema:{type:'string'},default:'기본 검색어'},{id:'choice',type:'multi',required:true,authored_schema:{type:'array',items:{type:'integer',enum:[0,2]}},options:[{value:0,label:'영점'},{value:2,label:'둘'}],default:[0]},{id:'number',type:'number',authored_schema:{type:'number'},default:0},{id:'bool',type:'boolean',authored_schema:{type:'boolean'},default:false},{id:'nullable',type:'text',authored_schema:{anyOf:[{type:'string'},{type:'null'}]},default:null},{id:'legacy',type:'text',default:'legacy-default'}],definition={nodes:{j:{inputs:fields}}};
 const fresh=html('workRunStartFieldsHTML(data,selection,definition)',{data,selection:{},definition});assert.match(fresh,/value="기본 검색어"/);assert.match(fresh,/value="0" selected>영점/);assert.match(fresh,/id="ew-start-number"[^>]*value="0"/);assert.match(fresh,/value="false" selected/);assert.match(fresh,/data-authored-null-for="nullable"[^>]* checked/);assert.doesNotMatch(fresh,/value="legacy-default"/);
 const resumed=html('workRunStartFieldsHTML(data,selection,definition)',{data,selection:{start_inputs:{w:{text:'',choice:[],number:2,bool:true}}},definition});assert.doesNotMatch(resumed,/value="기본 검색어"|value="0" selected>영점/);assert.match(resumed,/id="ew-start-text"[^>]*value=""/);assert.match(resumed,/id="ew-start-number"[^>]*value="2"/);assert.match(resumed,/value="true" selected/);assert.doesNotMatch(resumed,/data-authored-present-for="nullable"[^>]* checked/);assert.doesNotMatch(resumed,/data-authored-null-for="nullable"[^>]* checked/);
});

test('authored evidence uses server effective arguments and labels omitted defaults without guessing from schemas',()=>{
 const tool={source:'authored',version:1,input_schema:{properties:{unrecorded:{type:'string',default:'must-not-guess'}}},input_ui:{kept:{label:'직접 입력'},empty:{label:'빈 값'},flag:{label:'사용 여부'},fallback:{label:'기본 검색어'}}},attempt={snapshot:{shared_tool:tool,arguments:{kept:0,empty:[],flag:false},effective_arguments:{kept:0,empty:[],flag:false,fallback:'서버가 사용한 값'}},inputs:{fallback:'wrong-input-field'}};
 const actual=html('workAuthoredStageValues({}, {}, attempt)',{attempt});assert.deepEqual(JSON.parse(JSON.stringify(actual)),attempt.snapshot.effective_arguments);const markup=html('workAuthoredValuesHTML(tool,values,submitted)',{tool,values:actual,submitted:attempt.snapshot.arguments});assert.match(markup,/<dt>기본 검색어<\/dt><dd>서버가 사용한 값 <small>기본값<\/small>/);assert.match(markup,/<dt>직접 입력<\/dt><dd>0<\/dd>/);assert.match(markup,/<dt>빈 값<\/dt><dd>선택하지 않음<\/dd>/);assert.match(markup,/<dt>사용 여부<\/dt><dd>아니요<\/dd>/);assert.doesNotMatch(markup,/must-not-guess|wrong-input-field/);
 delete attempt.snapshot.effective_arguments;assert.deepEqual(JSON.parse(JSON.stringify(html('workAuthoredStageValues({}, {}, attempt)',{attempt}))),attempt.snapshot.arguments);attempt.evidence_access='requires_current_source_access';assert.deepEqual(JSON.parse(JSON.stringify(html('workAuthoredStageValues({}, {}, attempt)',{attempt}))),{});
});

test('authored unknown and blocked cards show their unavailable verdict status only once',()=>{
 for(const status of ['unknown','blocked']){const {data,attempt}=authoredExecutionData();attempt.status=status;attempt.result={source:'authored',status,completeness:'unknown',items:[],count:0};Object.assign(data.run.jobs.j,{status,result:attempt.result,can_decide:false});const out=authoredScreen(data).body,section=out.match(/<section class="ew-authored-verdict">([\s\S]*?)<\/section>/)?.[1];assert.ok(section);assert.match(section,/<h4>사람이 확인<\/h4><span>[^<]+<\/span>/);assert.equal((section.match(/<span\b/g)||[]).length,1,status);assert.doesNotMatch(section,/ew-authored-awaiting|data-action="stage_verdict"/);}
});

test('tools keep the selected screen while changing factory and system',async()=>{
 const h=controller(),state={capabilities:{actor_id:'a',is_admin:true},systems:['EMS','FDC'],factories:[{id:'f1',system_id:'EMS',name:'천안'}],operations:{tool_drafts:[],shared_tools:[],tools:[]},workflows:[]};
 h.api.setState(state);h.api.setSelection({mode:'author',tab:'tools',system_id:'EMS',factory_id:''});
 h.setReply((url)=>url.includes('/workspace')?state:{ok:true});
 await h.api.handleClick({dataset:{action:'choose_factory',factoryId:'f1'}});assert.equal(h.api.snapshot().selection.tab,'tools');assert.equal(h.api.snapshot().selection.factory_id,'f1');
 await h.api.handleClick({dataset:{action:'choose_system',systemId:'FDC'}});assert.equal(h.api.snapshot().selection.tab,'tools');assert.equal(h.api.snapshot().selection.system_id,'FDC');assert.equal(h.api.snapshot().selection.factory_id,'');
});

// The settings entry now lives on Native's AI assistants page.
test('Native AI assistants opens Work settings in place with freshly read grant choices',async()=>{
 const h=workToolUpdateHarness({state:'missing'});h.context.location.pathname='/workspace/models';
 const fresh={ok:true,capabilities:{is_admin:true,actor_id:'admin'},people:[{id:'current-user',name:'현재 사용자',value:{kind:'user'}}],native_groups:[{id:'current-group',name:'현재 그룹'}]};
 h.setReply(call=>call.url==='/api/ees-work/workspace'?fresh:call.url.endsWith('/status')?h.status:{ok:true});
 h.setDialog(options=>{h.dialogs.push(options);return Promise.resolve(false);});
 await h.api.sourceAction({action:'admin_work_tool'});
 assert.equal(h.context.location.pathname,'/workspace/models');assert.equal(h.calls.length,2);
 assert.match(h.dialogs[0].html,/current-user/);assert.match(h.dialogs[0].html,/current-group/);
 assert.equal(h.calls.some(call=>call.options.method==='POST'),false);
});
test('Native Work settings cannot reuse revoked administration or a stale account read',async()=>{
 for(const stale of [false,true]){
  const h=workToolUpdateHarness(),read=deferred();h.context.location.pathname='/workspace/models';h.setReply(()=>read.promise);
  const task=h.api.setupWorkTool();if(stale)h.setAuth('other-account');
  read.resolve({ok:true,capabilities:{is_admin:stale,actor_id:'admin'}});
  if(stale)await task;else await assert.rejects(task,/관리자/);
  assert.equal(h.calls.length,1);assert.equal(h.dialogs.length,0);
 }
});

// ---- 2026-11-20, design mock 21 revision 2: the editor's try goes through the launcher's request boundary ----
test('mock 21: the editor try reads and writes in POST bodies only and its failures stay off the work screen',async()=>{
 const h=controller(),key='window-key-0123456789';h.api.setState({capabilities:{actor_id:'a'},workflows:[],runs:[]});h.api.setSelection({mode:'author',workflow_id:'w',system_id:'EMS'});
 h.setReply(call=>call.url==='/api/ees-work/workspace/try'?{ok:true,try:null,operations:{},workflow:{id:'w',revision:1}}:call.body?.action==='human_confirm'?{ok:false,error:{code:'revision_conflict',message:'시험이 바뀌었습니다.'}}:{ok:true,run_id:'try-1'});
 const read=await h.designer.callbacks.tryRead({workflow_id:'w',system_id:'EMS',factory_id:'',try_window:key});
 const sent=h.calls.at(-1);assert.equal(sent.url,'/api/ees-work/workspace/try');assert.equal(sent.options.method,'POST');assert.equal(sent.body.try_window,key);assert.equal(read.try,null);
 await assert.rejects(h.designer.callbacks.tryCommand('workspace/command',{action:'human_confirm',run_id:'try-1',job_id:'c',item_id:'i',try_window:key,expected_revision:3}),/시험이 바뀌었습니다/);
 assert.equal(h.calls.at(-1).body.expected_revision,3);assert.ok(h.calls.at(-1).body.request_id);assert.equal(h.api.snapshot().error,'','a try failure is not the work screen error line');
 await h.designer.callbacks.tryCommand('operations',{action:'execute_job',run_id:'try-1',job_id:'d',try_window:key,expected_revision:4});assert.equal(h.calls.at(-1).url,'/api/ees-work/operations');assert.equal(h.calls.at(-1).body.try_window,key);
 assert.ok(h.calls.every(call=>!call.url.includes(key)),'the key never travels in a URL');
 assert.equal(h.calls.some(call=>call.body?.action==='save_ui'),false);assert.doesNotMatch(JSON.stringify(h.api.snapshot().selection),/try|window-key/);
 // 업무에서 보기 opens this procedure on the work side.
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a'},systems:['EMS'],workflows:[],runs:[],ui_state:{revision:0,state:{}}}:{ok:true});
 await h.designer.callbacks.navigate('work',{tab:'overview',workflow_id:'w',run_id:'',job_id:'',stage_id:'',stage_overview:false});
 const selection=h.api.snapshot().selection;assert.equal(selection.mode,'work');assert.equal(selection.workflow_id,'w');assert.equal(selection.tab,'overview');
});
test('mock 21: a running try job keeps the refresh at 2.5 seconds and each author refresh re-reads the try',async()=>{
 const h=controller();let reads=0,active=true;h.designer.refreshTry=()=>{reads++;};h.designer.tryActive=()=>active;
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,capabilities:{actor_id:'a',can_author:true},systems:['EMS'],workflows:[],runs:[],ui_state:{revision:0,state:{}}}:{ok:true});
 h.api.setSelection({mode:'author',system_id:'EMS',workflow_id:'',tab:'overview'});await h.api.refresh();assert.equal(reads,1);assert.equal(h.delays.at(-1),2500);
 active=false;await h.api.refresh();assert.equal(reads,2);assert.equal(h.delays.at(-1),30000);
 active=true;h.api.setSelection({mode:'work'});await h.api.refresh();assert.equal(reads,2,'the work side has no try');assert.equal(h.delays.at(-1),30000);
});
